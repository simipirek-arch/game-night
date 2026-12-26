// Defects found by the soak test (test/soak.js) and by reading: each of these broke or stopped a match once.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addWild } from '../server/ai.js';
import { FakeSocket, setup } from './fixtures.js';
import { soak } from './soak.js';

test('a hurt wolf retreats although no hunter is left, and later calms down', () => {
  const h = setup(2);
  h.live();
  const [hunter, animal] = h.players[0].role === 'hunter' ? h.players : [h.players[1], h.players[0]], wolf = addWild(h.g, 'wolf', [0, 0, -30]);
  h.put(animal, 40, -40);
  h.room.disconnect(hunter, hunter.sock);
  wolf.hp = 5; // hurt by fire or a trap
  h.step(9);
  assert.deepEqual(h.errors, []);
  assert.notEqual(wolf.mood, 'retreat');
});

test('one animal or bot whose mind fails does not stop the others', () => {
  const h = setup(2);
  h.room.message(h.players[0], { t: 'bot', team: 'B', add: true });
  h.live();
  const bot = [...h.g.players.values()].find((p) => p.bot), wolf = addWild(h.g, 'wolf', [0, 0, -30]), boar = addWild(h.g, 'boar', [5, 0, -30]);
  wolf.brain = () => { throw new Error('confused'); };
  h.step(0.6);
  Object.defineProperty(bot, 'stunUntil', { configurable: true, get() { throw new Error('dizzy'); }, set() {} });
  h.step(3);
  assert.equal(h.g.match.phase, 'live');
  assert.ok(boar.thinkAt > h.clock.ms - 1000);
  assert.ok(h.errors.length > 1 && h.errors.length <= 5, `${h.errors.length} lines in the log`);
});

test('F pressed twice at the truck: the driver stays at the wheel', () => {
  const h = setup(2);
  h.live();
  const p = h.players.find((q) => q.role === 'hunter'), t = h.g.truck;
  h.put(p, t.pos[0] - 2, t.pos[2]);
  h.msg(p, { t: 'act', a: 'enter', seat: 0 });
  h.msg(p, { t: 'act', a: 'enter', seat: 0 });
  assert.equal(p.seat, 0);
  assert.deepEqual(t.seats, [p.id, null, null, null]);
});

test('who leaves on purpose frees the place at once and may come back under the same name', () => {
  const h = setup(3), [host, b] = h.players;
  h.live();
  h.room.disconnect(b, b.sock, true);
  assert.equal(h.room.players.size, 2);
  assert.equal(h.room.join(new FakeSocket(), 'P2', null).player.name, 'P2');
  h.room.disconnect(host, host.sock); // a dropout: the place waits
  assert.equal(h.room.players.size, 3);
  h.step(1);
  assert.deepEqual(h.errors, []);
});

for (const [people, bots] of [[8, 0], [3, 5]]) {
  test(`minutes of random play in all modes: ${people} people, ${bots} bots`, () => {
    const s = soak({ minutes: 9, seed: 20 + people, people, bots, matchLimit: 2.5 });
    assert.ok(s.matches >= 3 && Object.keys(s.modes).length >= 3, JSON.stringify(s.modes));
  });
}
