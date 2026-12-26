import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIRDROP, EVENTS, EVENT_LEVELS, TEAM_MODE, WEAPONS } from '../shared/defs.js';
import { planEvents, startEvent } from '../server/events.js';
import { rng } from '../shared/rng.js';
import { FakeSocket, setup } from './fixtures.js';

const live = (h) => { h.g.match.endsAt = h.g.now; h.step(0.1); };
/** Room in the live phase of a round with the given event. */
function round(id, { n = 2, drop = null, settings = {} } = {}) {
  const h = setup(n, { events: 'off', ...settings });
  h.start();
  h.g.plan[0] = { event: id, drop };
  startEvent(h.g, 0, h.g.settings.roundTime);
  live(h);
  assert.equal(h.g.match.phase, 'live');
  if (id !== 'goldduck') h.clearWild();
  return h;
}
const plan = (n, events, mode = 'teams', seed = 3, forced = []) => planEvents({ settings: { events }, mode: { id: mode }, random: rng(seed) }, n, forced);
const drop = (h) => h.g.happen.drops[0];
/** Straight to the moment when the crate is on the ground. */
function landed(h) {
  h.g.happen.dropAt[0] = h.g.now;
  h.step(0.1);
  assert.ok(drop(h), 'no crate');
  h.step(AIRDROP.fall + 0.1);
  return drop(h);
}

test('setting: off, sometimes and always; shown to everybody, nonsense is ignored', () => {
  const h = setup(2);
  assert.equal(h.players[1].sock.last('lobby').settings.events, 'some');
  h.msg(h.players[0], { t: 'settings', events: 'all' });
  assert.equal(h.players[1].sock.last('lobby').settings.events, 'all');
  for (const events of ['x', '__proto__', null, 3]) h.msg(h.players[0], { t: 'settings', events });
  h.msg(h.players[1], { t: 'settings', events: 'off' });
  assert.equal(h.room.settings.events, 'all');
  assert.deepEqual(Object.keys(EVENT_LEVELS), ['off', 'some', 'all']);
});

test('plan: nothing when off, half of the rounds from the second on, every round when always; no event twice in a row', () => {
  assert.ok(plan(50, 'off').every((r) => r.event === null && r.drop === null));
  const some = Array.from({ length: 200 }, (_, i) => plan(6, 'some', 'teams', i + 1)), rest = some.flatMap((p) => p.slice(1));
  assert.ok(some.every((p) => p[0].event === null));
  const share = rest.filter((r) => r.event).length / rest.length;
  assert.ok(share > 0.44 && share < 0.56, `${share}`);
  const all = plan(4000, 'all');
  assert.ok(all.every((r, i) => r.event && r.event !== all[i - 1]?.event));
  const count = (id) => all.filter((r) => r.event === id).length;
  for (const id in EVENTS) assert.ok(count(id) > 200, `${id} ${count(id)}`);
  assert.ok(count('storm') > count('sale'));
  const drops = all.filter((r) => r.event !== 'drops'), k = drops.filter((r) => r.drop !== null).length / drops.length;
  assert.ok(k > 0.55 && k < 0.65, `${k}`);
  assert.ok(all.every((r) => r.event !== 'drops' || r.drop === null));
});

test('plan: co-op keeps the fog of its wave and has nothing that needs free wildlife', () => {
  const forced = [null, null, null, null, 'fog', null];
  for (let i = 1; i < 60; i++) {
    const p = plan(6, 'all', 'coop', i, forced);
    assert.equal(p[4].event, 'fog');
    assert.ok(p.every((r, j) => !['goldduck', 'sale'].includes(r.event) && r.event !== p[j - 1]?.event));
  }
  assert.equal(plan(6, 'off', 'coop', 1, forced)[4].event, 'fog');
});

test('fair: round n of both halves has the same event and the same number of crates', () => {
  const h = setup(2, { events: 'all', roundsPerHalf: 4, roundTime: 60 });
  h.start();
  h.step(0.1);
  const seen = [[], []];
  for (let half = 0; half < 2; half++) {
    for (let r = 0; r < 4; r++) {
      seen[half].push([h.g.match.event?.id, h.g.happen.dropAt.length]);
      assert.deepEqual([h.g.match.half, h.g.match.round], [half + 1, r + 1]);
      assert.equal(h.players[0].sock.last('R').event.id, h.g.match.event.id); // already in prep
      live(h); live(h); live(h);
      if (h.g.match.phase === 'halftime') live(h);
    }
  }
  assert.deepEqual(seen[0], seen[1]);
  assert.deepEqual(h.errors, []);
});

test('storm: a marked place near somebody but under nobody, then 60 damage in 3.5 m', () => {
  const h = round('storm'), [a, b] = h.players, E = EVENTS.storm;
  h.put(a, 30, 20); h.put(b, 34, 24);
  let n = 0;
  for (let k = 0; k < 12; k++) {
    h.g.happen.boltAt = h.g.now; h.g.match.endsAt = h.g.now + 60000;
    h.step(0.05);
    const s = h.g.happen.bolts[0];
    if (!s) continue;
    n++;
    for (const p of [a, b]) assert.ok(Math.hypot(p.pos[0] - s.p[0], p.pos[2] - s.p[2]) > E.radius);
    assert.ok(Math.min(...[a, b].map((p) => Math.hypot(p.pos[0] - s.p[0], p.pos[2] - s.p[2]))) <= E.near[1] + 0.1);
    a.hp = a.maxHp; b.hp = b.maxHp = 100;
    h.put(a, s.p[0] + 2, s.p[2], s.p[1]); h.put(b, s.p[0] + E.radius + 0.3, s.p[2], s.p[1]);
    h.step(E.warn - 0.2);
    assert.equal(a.hp, a.maxHp);
    h.step(0.3);
    assert.equal(a.hp, a.maxHp - E.dmg);
    assert.equal(b.hp, 100);
    h.put(a, 30, 20); h.put(b, 34, 24);
  }
  assert.ok(n > 8);
  const bolts = a.sock.events('bolt'), strikes = a.sock.events('strike');
  assert.equal(bolts.length, strikes.length);
  assert.equal(bolts[0].time, E.warn);
  assert.deepEqual(h.errors, []);
});

test('storm: every 12 to 20 seconds; whoever is under a roof is safe, a duck above it is not', () => {
  const h = round('storm', { settings: { roundTime: 300 } }), [a] = h.players;
  h.step(200);
  const n = a.sock.events('strike').length;
  assert.ok(n >= 9 && n <= 17, `${n}`);
  h.g.happen.bolts = [{ id: 99, p: [3, 0, 22], at: h.g.now }]; // under the low bridge
  h.put(a, 3, 22); a.hp = a.maxHp;
  h.g.happen.boltAt = Infinity;
  h.step(0.1);
  assert.equal(a.hp, a.maxHp);
  h.g.happen.bolts = [{ id: 100, p: [3, 0, 28], at: h.g.now }];
  h.put(a, 3, 28, 3);
  h.step(0.1);
  assert.equal(a.hp, a.maxHp - EVENTS.storm.dmg);
});

test('storm: the dead belong to nobody, the round goes on', () => {
  const h = round('storm', { n: 4 }), a = h.players.find((p) => p.role === 'hunter'), b = h.players.find((p) => p.role === 'animal');
  h.g.happen.boltAt = Infinity;
  a.hp = b.hp = 20;
  h.put(a, 30, 20); h.put(b, 31, 20);
  h.g.happen.bolts = [{ id: 9, p: [30, 0, 20], at: h.g.now }];
  h.step(0.1);
  assert.equal(a.st, 'down'); assert.equal(b.st, 'dead');
  assert.deepEqual(h.g.match.score, { A: 0, B: 0 });
  h.step(16);
  assert.deepEqual(h.errors, []);
});

test('crate: comes down within the round, marked for all; a hunter gets a strong gun with ammunition', () => {
  const h = round(null, { drop: 0.5 }), [a, b] = h.players;
  assert.ok(h.g.happen.dropAt[0] - h.g.now >= (AIRDROP.at[0] - 1) * 1000 && h.g.happen.dropAt[0] - h.g.now <= AIRDROP.at[1] * 1000);
  const d = landed(h);
  assert.deepEqual(a.sock.last('R').drops.map((x) => [x.id, x.p]), [[d.id, d.p]]);
  assert.ok(h.g.world.groundAt(d.p[0], d.p[2]) - h.g.map.heightAt(d.p[0], d.p[2]) < 0.4);
  const before = a.guns.length;
  h.put(a, d.p[0] + 1, d.p[2], d.p[1]); h.put(b, 30, 20);
  h.msg(a, { t: 'hold', k: 'crate', id: d.id, on: true });
  h.step(AIRDROP.hold - 0.3);
  assert.equal(d.by, null);
  h.step(0.5);
  assert.equal(d.by, a.id);
  const got = b.sock.events('crate')[0];
  assert.equal(got.id, a.id);
  assert.ok(AIRDROP.guns.includes(got.k) && a.guns.includes(got.k) && a.guns.length === before + 1);
  assert.equal(got.name, WEAPONS[got.k].name);
  assert.equal(a.ammo[got.k], WEAPONS[got.k].mag + WEAPONS[got.k].reserve);
  h.step(5);
  assert.equal(b.sock.decoder && h.g.stateR().drops, null);
  assert.deepEqual(h.errors, []);
});

test('crate: not in the air, not from afar, letting go starts again; an animal gets a weapon or money and health', () => {
  const seen = new Set();
  for (let i = 0; i < 12; i++) {
    const h = round(null, { drop: 0.5 }), b = h.players[1];
    for (let k = 0; k < i; k++) h.g.random();
    h.g.happen.dropAt[0] = h.g.now;
    h.step(0.1);
    const d = drop(h);
    h.put(b, d.p[0], d.p[2], d.p[1]);
    h.msg(b, { t: 'hold', k: 'crate', id: d.id, on: true });
    assert.equal(b.hold, null, 'still in the air');
    h.step(AIRDROP.fall);
    h.put(b, d.p[0] + AIRDROP.reach + 1, d.p[2], d.p[1]);
    h.msg(b, { t: 'hold', k: 'crate', id: d.id, on: true });
    assert.equal(b.hold, null, 'too far');
    h.put(b, d.p[0], d.p[2], d.p[1]);
    h.msg(b, { t: 'hold', k: 'crate', id: d.id, on: true }); h.step(2);
    h.msg(b, { t: 'hold', k: 'crate', id: d.id, on: false }); h.msg(b, { t: 'hold', k: 'crate', id: d.id, on: true }); h.step(2);
    assert.equal(d.by, null);
    b.hp = 10; const money = b.money;
    h.step(1.2);
    assert.equal(d.by, b.id);
    const { k } = b.sock.events('crate')[0];
    seen.add(k === 'money');
    if (k === 'money') { assert.equal(b.hp, b.maxHp); assert.ok(b.money >= money + AIRDROP.money); } else assert.ok(b.arms.includes(k));
    assert.deepEqual(h.errors, []);
  }
  assert.equal(seen.size, 2);
});

test('crate: the first one has it, the other one only sees that', () => {
  const h = round(null, { drop: 0.5 }), [a, b] = h.players, d = landed(h);
  h.put(a, d.p[0] + 1, d.p[2], d.p[1]); h.put(b, d.p[0] - 1, d.p[2], d.p[1]);
  h.msg(a, { t: 'hold', k: 'crate', id: d.id, on: true }); h.step(0.5);
  h.msg(b, { t: 'hold', k: 'crate', id: d.id, on: true }); h.step(3);
  assert.equal(d.by, a.id);
  assert.equal(b.hold, null);
  assert.equal(h.g.players.get(b.id).arms.length, 1);
  assert.equal(b.sock.events('crate').length, 1);
});

test('Shoz zbraní: two crates in a round, also in a short one', () => {
  for (const roundTime of [60, 120]) {
    const h = round('drops', { settings: { roundTime } });
    h.step(roundTime - AIRDROP.left);
    assert.equal(new Set(h.players[0].sock.msgs.flatMap((m) => m.drops ?? []).map((d) => d.id)).size, 2);
    assert.ok(h.g.happen.drops.every((d) => h.g.now >= d.land));
  }
});

test('coming back and joining in the middle: crate, presents and the glowing circle are there', () => {
  const h = round('gifts', { drop: 0.5 }), [a] = h.players;
  landed(h);
  const back = h.room.join(new FakeSocket(), 'x', a.token).player, late = h.room.join(new FakeSocket(), 'Pozdě', null).player;
  for (const p of [back, late]) { const R = p.sock.last('R'); assert.equal(R.event.id, 'gifts'); assert.equal(R.drops.length, 1); assert.ok(R.gifts.length > 5); assert.equal(R.giftsOpen.length, R.gifts.length); }
  const s = round('storm');
  s.g.happen.boltAt = s.g.now; s.step(0.05);
  const p = s.room.join(new FakeSocket(), 'Pozdě', null).player;
  assert.equal(p.sock.events('bolt').length, s.g.happen.bolts.length);
  s.step(3);
  assert.equal(p.sock.events('strike').length, 1);
});

test('presents: money, health or a bang that never kills', () => {
  const h = round('gifts', { settings: { roundTime: 300 } }), [a] = h.players, { gifts } = h.g.happen, kinds = {};
  assert.ok(gifts.length > 8);
  for (const [i, p] of gifts.entries()) {
    a.hp = i % 2 ? 5 : a.maxHp;
    h.put(a, p[0], p[2], p[1]);
    h.step(0.2);
    assert.ok(a.hp >= 1 && a.st === 'alive');
    const e = a.sock.events('gift').at(-1);
    assert.equal(e.i, i);
    kinds[e.k] = (kinds[e.k] ?? 0) + 1;
    h.put(a, 30, 20); h.step(0.1);
  }
  assert.equal(a.sock.events('gift').length, gifts.length);
  assert.ok(kinds.bang && kinds.money, JSON.stringify(kinds));
});

test('golden duck: one, flies far, is shown to all after 30 s until it is sold', () => {
  const h = round('goldduck', { settings: { roundTime: 300 } }), [a] = h.players;
  const gold = [...h.g.wildlife.values()].filter((w) => w.gold);
  assert.equal(gold.length, 1);
  let far = 0; const from = [...gold[0].pos];
  for (let i = 0; i < 27; i++) { h.step(1); far = Math.max(far, Math.hypot(gold[0].pos[0] - from[0], gold[0].pos[2] - from[2])); }
  assert.ok(far > 15, `${far}`);
  assert.equal(a.sock.events('gold').length, 0);
  h.step(5);
  assert.deepEqual(a.sock.events('gold').at(-1).p.length, 3);
  h.g.defeat(gold[0], a, 'pistol');
  h.step(1.2);
  const c = [...h.g.carcasses.values()].find((x) => x.gold), money = a.money;
  assert.ok(Math.hypot(a.sock.events('gold').at(-1).p[0] - c.pos[0]) < 3);
  h.g.carcasses.delete(c.id); h.g.mode.onSale(h.g, c, a);
  assert.equal(a.money, money + 270);
  h.step(1.2);
  assert.equal(a.sock.events('gold').at(-1).p, null);
});

test('the end of a round takes everything away', () => {
  for (const id of ['storm', 'gifts', 'goldduck', 'drops']) {
    const h = round(id, { drop: id === 'drops' ? null : 0.5 });
    if (id !== 'drops') { h.g.happen.dropAt[0] = h.g.now; }
    h.step(16);
    h.g.match.endsAt = h.g.now; h.step(0.2);
    assert.equal(h.g.match.phase, 'roundEnd');
    const { drops, gifts, giftsOpen } = h.g.stateR();
    assert.deepEqual([drops, gifts, giftsOpen, h.g.happen.bolts.length], [null, null, null, 0]);
    h.g.plan[1] = { event: null, drop: null };
    h.step(TEAM_MODE.roundEndTime + 1);
    assert.equal(h.players[0].sock.last('R').event, null);
    const n = h.players[0].sock.events('strike').length;
    h.step(40);
    assert.equal(h.players[0].sock.events('strike').length, n);
    assert.deepEqual(h.errors, []);
  }
});

test('nobody is there for a while: nothing strikes or lands in the meantime', () => {
  const h = round(null, { drop: 0.5 }), [a, b] = h.players;
  h.g.happen.dropAt[0] = h.g.now; h.step(1);
  const left = drop(h).land - h.g.now;
  h.room.disconnect(a, a.sock); h.room.disconnect(b, b.sock);
  h.step(30);
  h.room.join(new FakeSocket(), 'x', a.token);
  h.step(0.1);
  assert.ok(Math.abs(drop(h).land - h.g.now - left) < 200);
});

test('free-for-all: an event for each district, crates and the golden duck with it', () => {
  const h = setup(3, { mode: 'ffa', ffaTime: 600, events: 'all' });
  h.start(); h.step(0.1);
  assert.ok(h.g.match.event);
  h.g.plan[0] = { event: 'goldduck', drop: 0.1 };
  startEvent(h.g, 0, 150);
  live(h);
  h.step(1);
  assert.equal([...h.g.wildlife.values()].filter((w) => w.gold).length, 1);
  const a = h.players[0], c = { s: 'duck', gold: true, wild: true, id: 9 }, money = a.money;
  h.g.mode.onSale(h.g, c, a);
  assert.equal(a.money, money + 270);
  h.step(60);
  assert.ok(a.sock.msgs.some((m) => m.drops?.length));
  assert.deepEqual(h.errors, []);
});

test('co-op: the event comes with the wave and leaves with it', () => {
  const h = setup(2, { mode: 'coop', events: 'all' });
  h.start(); h.step(0.1);
  h.g.plan[0] = { event: 'night', drop: 0.5 };
  assert.equal(h.g.match.event, null);
  live(h);
  assert.equal(h.g.match.event.id, 'night');
  h.g.happen.dropAt[0] = h.g.now; h.step(0.2);
  assert.equal(h.g.happen.drops.length, 1);
  live(h);
  assert.equal(h.g.match.phase, 'prep');
  assert.equal(h.g.match.event, null);
  assert.equal(h.g.stateR().drops, null);
  assert.deepEqual(h.errors, []);
});

test('bots walk out of the circle and open the crate', () => {
  let opened = 0;
  for (let i = 0; i < 3; i++) {
    const h = setup(1, { events: 'off' });
    h.room.onBot('A', true); h.room.onBot('B', true);
    h.start(); live(h); h.clearWild();
    const [a, b] = [...h.g.players.values()].filter((p) => p.bot);
    h.put(h.players[0], -40, 40);
    h.step(1);
    h.g.happen.bolts = [{ id: 1, p: [...a.pos], at: h.g.now + 2500 }];
    const hp = a.hp;
    h.step(2.6);
    assert.equal(a.hp, hp, 'still in the circle');
    h.g.happen.dropAt = [h.g.now];
    b.st = 'dead'; b.respawnAt = Infinity; // a quiet place
    h.step(0.1);
    h.step(AIRDROP.fall + 25);
    if (h.players[0].sock.events('crate').length) opened++;
    assert.deepEqual(h.errors, []);
  }
  assert.ok(opened >= 2, `${opened}`);
});
