// Animal weapons, their market, assists, the bounty and the round events.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './fixtures.js';
import {
  ANIMALS, ANIMAL_GRIP, ANIMAL_LOADOUT, ANIMAL_MONEY as M, ANIMAL_WEAPONS as W, ANIMAL_WEAPON_IDS, EVENTS, F, HUNTER, TEAM_MODE as T, WEAPONS,
  armSlotFor, priceOf, sawFuel,
} from '../shared/defs.js';
import { damage } from '../server/combat.js';
import { spawnCarcass } from '../server/carcasses.js';
import { damageTruck } from '../server/truck.js';

const N = [0, 0, -1], S = [0, 0, 1];
/** Live match: hunter a at the origin, animal b south of it, looking at it (yaw 0 = north). */
function duel(species = 'wolf', arms = ['machete'], n = 2, z = 2) {
  const h = setup(n), [a, b] = h.players;
  h.start();
  h.msg(b, { t: 'species', s: species });
  h.step(T.prepTime + 0.1);
  h.clearWild();
  h.put(a, 0, 0);
  h.put(b, 0, z);
  b.arms = arms; b.spawnedAt = -1e9;
  a.flags = b.flags = F.GROUND;
  const swing = (w, c = 0, d = N) => h.msg(b, { t: 'swing', w, o: [0, 1, z], d, c });
  const hold = (w, f = F.GROUND) => h.msg(b, { t: 's', p: b.pos, v: [0, 0, 0], y: b.yaw, x: 0, f, w: ANIMAL_WEAPON_IDS.indexOf(w) });
  const hurt = (fn) => { a.hp = a.maxHp = 1000; fn(); return 1000 - a.hp; };
  const row = () => { h.step(0.05); return a.sock.last('S').a.find((r) => r[0] === b.id); };
  return { h, a, b, swing, hold, hurt, row, grip: ANIMAL_GRIP[species] };
}
const ev = (p, t) => p.sock.events(t);

test('melee: every blade hurts by its data and the grip, in front and in range only', () => {
  for (const species of Object.keys(ANIMALS)) for (const [id, w] of Object.entries(W)) {
    if (w.type !== 'melee') continue;
    const { h, a, b, swing, hurt, grip } = duel(species, [id]);
    assert.equal(hurt(() => swing(id)), Math.round(w.dmg * grip), `${species} ${id}`);
    h.step(2);
    assert.equal(hurt(() => swing(id, 0, S)), 0, 'backwards');
    h.step(2);
    h.put(b, 0, w.range + ANIMALS[species].radius + 2.5);
    assert.equal(hurt(() => swing(id)), 0, 'too far');
    h.step(2);
    h.put(b, 0, w.range + HUNTER.radius + 0.4);
    assert.ok(hurt(() => swing(id)) > 0, 'a bit of slack for lag');
    h.step(0.05);
    const d = ev(b, 'dmg').at(-1);
    assert.equal(d.w, id);
    assert.equal(d.p.length, 3);
    assert.ok(a.sock.events('push').length);
  }
});

test('melee: only owned weapons, a rate limit, walls stop it, burrowed and seated animals cannot', () => {
  const { h, a, b, swing, hurt } = duel('rabbit');
  assert.equal(hurt(() => swing('axe')), 0);
  assert.equal(hurt(() => { for (let i = 0; i < 20; i++) swing('machete'); }), Math.round(W.machete.dmg * ANIMAL_GRIP.rabbit));
  h.step(2);
  h.put(a, 9.5, 0); h.put(b, 11, 0); // the thin wall is in between
  assert.equal(hurt(() => swing('machete', 0, [-1, 0, 0])), 0);
  h.step(0.05);
  assert.equal(ev(a, 'clash').length, 1);
  h.step(2);
  h.put(a, 0, 0); h.put(b, 0, 2);
  h.msg(b, { t: 'atk', k: 'special', o: [0, 0, 0], d: N });
  assert.equal(hurt(() => swing('machete')), 0);
});

test('combo: steps count only in order and in time', () => {
  const { h, a, swing, hurt } = duel('wolf');
  const base = W.machete.dmg, big = Math.round(base * W.machete.combo[2]);
  assert.equal(hurt(() => swing('machete', 2)), base, 'no jump to the last step');
  h.step(W.machete.cooldown + 0.05);
  assert.equal(hurt(() => swing('machete', 1)), base);
  h.step(W.machete.cooldown + 0.05);
  assert.equal(hurt(() => swing('machete', 2)), big);
  h.step(W.machete.cooldown + 0.05);
  assert.equal(hurt(() => swing('machete', 0)), base);
  h.step(2);
  assert.equal(hurt(() => swing('machete', 1)), base, 'too late');
  h.step(0.5);
  assert.equal(hurt(() => swing('machete', 2)), base, 'a late one starts from zero');
  h.step(0.05);
  assert.deepEqual(ev(a, 'swing').map((e) => e.c), [0, 1, 2, 0, 0, 0].slice(0, ev(a, 'swing').length));
});

test('wind: the swing is announced once, at its start', () => {
  const { h, a, b, swing } = duel('bear', ['axe'], 3);
  h.msg(b, { t: 'wind', w: 'axe', c: 0 });
  h.step(0.3);
  assert.equal(ev(a, 'swing').length, 1);
  assert.equal(a.hp, 100);
  swing('axe');
  h.step(0.05);
  assert.equal(ev(a, 'swing').length, 1);
  assert.equal(a.st, 'down', 'the axe of a bear is one blow');
  assert.equal(ev(a, 'down')[0].w, 'axe');
});

test('nobody is hurt in prep and animals do not hurt each other', () => {
  const { h, b, swing, hurt } = duel('wolf', ['machete', 'chainsaw'], 4);
  const mate = h.players[3];
  h.put(mate, 0, 1); h.put(h.players[0], 40, 40);
  const hp = mate.hp;
  swing('machete');
  h.msg(b, { t: 'saw', on: true });
  h.step(1);
  assert.equal(mate.hp, hp);
  h.g.match.phase = 'prep'; h.g.match.endsAt = h.g.now + 1e5;
  h.put(h.players[0], 0, 0);
  assert.equal(hurt(() => { swing('machete'); h.step(1); }), 0);
});

test('chainsaw: damage per second, spin-up, fuel, refuel, stops with its owner', () => {
  const { h, a, b, hurt, row, hold } = duel('wolf', ['chainsaw'], 2, 1.6);
  const c = W.chainsaw;
  const on = () => h.msg(b, { t: 'saw', on: true });
  on();
  assert.equal(hurt(() => h.step(c.spinup - 0.1)), 0);
  h.step(0.1);
  assert.ok(row()[6] & F.RELOAD, 'revving is seen');
  const d = hurt(() => { for (let i = 0; i < 20; i++) { h.put(a, 0, 0); h.step(0.05); } });
  assert.ok(Math.abs(d - c.dps) < c.dps * 0.15, `${d} in a second`);
  h.put(a, 0, 40);
  h.step(c.fuel);
  assert.equal(b.saw, null, 'out of fuel');
  assert.deepEqual(ev(a, 'saw').map((e) => e.on), [true, false]);
  on();
  assert.equal(b.saw, null, 'needs some fuel first');
  h.step(c.refuel);
  assert.equal(b.fuel, c.fuel);
  on(); assert.ok(b.saw);
  hold('natural'); assert.equal(b.saw, null, 'put away');
  hold('chainsaw'); on(); assert.ok(b.saw);
  h.kill(b, a);
  assert.equal(b.saw, null);
  assert.equal(sawFuel(1, true, 3), 0);
  // The truck
  h.step(T.respawnTime + 0.2);
  const t = h.g.truck;
  h.put(b, t.pos[0], t.pos[2] + 3.6);
  on();
  h.step(1.4);
  assert.ok(t.maxHp - t.hp > c.truckDps * 0.7);
});

test('pan: a stun disarms and has a pause, the shield covers the front only', () => {
  const { h, a, b, swing, hold } = duel('boar', ['pan'], 2);
  a.hp = a.maxHp = 1000;
  swing('pan');
  h.step(0.05);
  assert.equal(ev(a, 'stun')[0].time, W.pan.stun);
  const hp = b.hp;
  h.shoot(a, b); assert.equal(b.hp, hp, 'a stunned hunter cannot shoot');
  h.step(W.pan.stun);
  h.shoot(a, b); assert.ok(b.hp < hp);
  swing('pan'); h.step(0.05);
  assert.equal(ev(a, 'stun').length, 1, 'no stun lock');
  // Shield
  h.put(a, 0, 0); h.put(b, 0, 10);
  const shot = () => { b.hp = 190; h.shoot(a, b, 'pistol', { hits: [{ id: b.id, part: 'head', n: 1 }] }); h.step(1); return 190 - b.hp; };
  const open = shot();
  hold('pan'); h.msg(b, { t: 'block', on: true });
  h.step(0.05);
  assert.ok(a.sock.last('S').a.find((r) => r[0] === b.id)[6] & F.AIM);
  assert.equal(shot(), Math.round(WEAPONS.pistol.dmg * (1 - W.pan.block)), 'and no headshot');
  assert.ok(open > 50);
  assert.equal(ev(a, 'blocked').at(-1).id, b.id);
  b.yaw = Math.PI; assert.equal(shot(), open, 'in the back');
  b.yaw = 0; swing('pan'); assert.equal(b.blocking, false, 'a swing lowers it');
  h.msg(b, { t: 'block', on: true }); hold('natural'); assert.equal(b.blocking, false, 'needs the pan in hand');
});

test('bat: knocks far and sends explosives back at their owner', () => {
  const { h, a, b, swing } = duel('wolf', ['bat'], 2);
  swing('bat'); h.step(0.05);
  assert.ok(Math.hypot(...ev(a, 'push')[0].v) > 15);
  let sent = 0;
  for (const id of ['dynamite', 'ducknade', 'c4', 'mine']) {
    h.step(2);
    h.put(a, 0, 0); h.put(b, 0, 4.5);
    a.hp = a.maxHp = 1000; a.st = 'alive'; b.hp = 115;
    a.guns.push(id); a.ammo[id] = 1;
    h.msg(a, { t: 'shoot', w: id, o: [0, 1.6, 0], d: [[0, 0.25, 1]] });
    let n = 0;
    const near = () => [...h.g.projectiles.values()].some((x) => x.by === a && !x.stuck && Math.hypot(x.pos[0], x.pos[1] - 1, x.pos[2] - 4.5) < 3.5);
    while (!near() && n++ < 60) h.step(0.05);
    swing('bat');
    h.step(0.1);
    const back = ev(a, 'reflect').filter((e) => e.by === b.id);
    assert.equal(back.length, ++sent, `${id} changed sides`);
    h.put(b, 0, 40);
    h.step(3);
    assert.ok(!h.g.projectiles.has(back.at(-1).id));
    assert.equal(b.hp, 115);
    assert.ok(ev(a, 'dmg').some((e) => e.by === b.id && e.id === a.id && e.amt > 15 && !e.w), id);
    h.g.projectiles.clear();
  }
  assert.deepEqual(h.errors, []);
});

test('pitchfork: thrown, gone, back after a while or when picked up', () => {
  const { h, a, b, swing, hurt, grip } = duel('boar', ['pitchfork'], 4, 12);
  const mate = h.players[3], hp = mate.hp;
  h.put(mate, 0, 6);
  const toss = (d = [0, 0, -1]) => h.msg(b, { t: 'toss', o: [b.pos[0], b.pos[1] + 1.05, b.pos[2]], d });
  assert.equal(hurt(() => { toss(); h.step(0.6); }), Math.round(W.pitchfork.thrown.dmg * grip));
  assert.equal(mate.hp, hp, 'flies past other animals');
  assert.equal(ev(a, 'proj')[0].w, 'pitchfork');
  h.put(b, 0, 2);
  assert.equal(hurt(() => { swing('pitchfork'); toss(); h.step(0.5); }), 0, 'empty hands');
  h.step(W.pitchfork.thrown.recover);
  assert.equal(ev(b, 'fork').length, 1);
  assert.equal(hurt(() => swing('pitchfork')), Math.round(W.pitchfork.dmg * grip));
  h.put(a, 40, 40); h.put(b, 9, 0);
  toss([1, 0, 0]); h.step(0.3);
  assert.ok(!b.fork);
  assert.equal(ev(b, 'stick').length, 1, 'sticks in the wall');
  assert.equal(ev(b, 'fork').length, 2, 'picked up next to the wall');
  h.step(1);
  h.put(b, 0, 0);
  toss([1, 0, 0]); h.step(0.6);
  assert.ok(b.fork.stuck);
  h.kill(b, a);
  assert.ok(!b.fork);
  assert.equal(h.g.projectiles.size, 0);
});

test('guns of animals: hunters and the truck only, falloff, rate', () => {
  const { h, a, b, hurt } = duel('wolf', ['nailgun', 'sawnoff'], 4, 5);
  const shoot = (w, id, n = 1) => h.msg(b, { t: 'shoot', w, o: [0, 1, 5], d: Array(W[w].pellets).fill(N), hits: [{ id, part: 'body', n }] });
  assert.equal(hurt(() => shoot('nailgun', a.id)), W.nailgun.dmg);
  assert.equal(hurt(() => shoot('sawnoff', a.id, 11)), W.sawnoff.dmg * 11);
  h.step(0.05);
  assert.deepEqual(ev(a, 'shot').map((e) => e.w), ['nailgun', 'sawnoff']);
  const mate = h.players[3], hp = mate.hp;
  h.step(2); shoot('sawnoff', mate.id, 11); assert.equal(mate.hp, hp);
  h.step(2); shoot('sawnoff', 'truck', 11); assert.ok(h.g.truck.hp < h.g.truck.maxHp);
  h.step(2);
  assert.ok(hurt(() => { for (let i = 0; i < 100; i++) shoot('nailgun', a.id); }) < W.nailgun.dmg * 8);
  h.msg(b, { t: 'shoot', w: 'ak', o: [0, 1, 5], d: [N], hits: [{ id: a.id, part: 'body', n: 1 }] });
  h.msg(a, { t: 'shoot', w: 'nailgun', o: [0, 1, 5], d: [N], hits: [{ id: b.id, part: 'body', n: 1 }] });
  assert.equal(b.hp, 115);
});

test('black market: money, places, replacing, selling', () => {
  const h = setup(2), [a, b] = h.players;
  h.start();
  assert.equal(b.money, M.start);
  assert.deepEqual(b.arms, ['machete']);
  const buy = (id, slot) => h.msg(b, { t: 'buy', kind: 'arm', id, slot });
  buy('bat');
  assert.deepEqual(b.arms, ['machete', 'bat']);
  assert.equal(b.money, M.start - W.bat.price);
  buy('axe'); assert.equal(b.arms.length, 2, 'too expensive');
  b.money = 5000;
  for (const id of ['natural', 'bat', 'ak', 'constructor', null]) buy(id);
  assert.equal(b.money, 5000);
  buy('chainsaw', 1);
  assert.deepEqual(b.arms, ['machete', 'chainsaw']);
  assert.equal(b.money, 5000 - W.chainsaw.price + W.bat.price / 2);
  h.step(0.1);
  assert.deepEqual(a.sock.last('R').players[1].arms, ['machete', 'chainsaw']);
  h.msg(b, { t: 'sell', arm: true, slot: 1 });
  assert.deepEqual(b.arms, ['machete']);
  for (const slot of [-1, 1, 5, 'x', null]) h.msg(b, { t: 'sell', arm: true, slot });
  h.msg(b, { t: 'sell', slot: 0 });
  assert.deepEqual([b.arms, b.slots[0]], [['machete'], 'pistol']);
  h.msg(a, { t: 'buy', kind: 'arm', id: 'bat' });
  assert.deepEqual(a.arms, ['machete'], 'not for hunters');

  h.step(T.prepTime); h.clearWild();
  b.money = 5000;
  h.put(b, 40, 40); b.spawnedAt = -1e9;
  buy('pan'); assert.equal(b.arms.length, 1, 'too far');
  const s = h.g.map.spawns.animals[0];
  h.put(b, s.x + 5, s.z); buy('pan'); assert.equal(b.arms.length, 2, 'at a den');
  h.put(b, 40, 40);
  h.kill(b, a);
  buy('axe', 0); assert.deepEqual(b.arms, ['axe', 'pan'], 'while dead');
  h.step(T.respawnTime + 0.2);
  assert.equal(b.st, 'alive');
  assert.deepEqual(b.arms, ['axe', 'pan'], 'arms survive death');
  h.put(b, 40, 40);
  buy('machete', 0); assert.equal(b.arms[0], 'machete', 'just respawned');
  h.step(ANIMAL_LOADOUT.shopTime + 0.2);
  buy('axe', 0); assert.equal(b.arms[0], 'machete');
  assert.deepEqual(h.errors, []);
});

test('armSlotFor', () => {
  assert.equal(armSlotFor([]), 0);
  assert.equal(armSlotFor(['machete'], 0), 1);
  assert.equal(armSlotFor(['axe', 'bat'], 0), 0);
  assert.equal(armSlotFor(['axe', 'bat']), 1);
  assert.equal(armSlotFor(['axe', 'bat'], 7), 1);
});

test('animal money: damage, kill, assist, bounty, flip, meal, round, half', () => {
  const h = setup(4, { roundTime: 30, roundsPerHalf: 2 }), [a, b, c, d] = h.players; // a, c hunt
  h.live();
  b.money = d.money = 0;
  damage(h.g, a, 30, { by: d, w: 'bat' });
  assert.equal(d.money, 30);
  h.g.mode.onSale(h.g, { s: 'wolf', wild: true }, a);
  h.g.mode.onSale(h.g, { s: 'wolf', wild: true }, c);
  h.step(0.1);
  assert.deepEqual(b.sock.last('R').players.map((p) => p.bounty), [M.bounty, 0, 0, 0], 'a tie stays with the first');
  h.kill(a, b, 'machete');
  h.step(HUNTER.bleedTime + 0.1);
  assert.equal(b.money, 70 + M.kill + M.bounty);
  assert.equal(d.money, 30 + M.assist);
  assert.equal(d.assists, 1);
  const k = ev(b, 'kill').at(-1);
  assert.deepEqual([k.w, k.as], ['machete', [d.id]]);
  const before = d.money;
  damageTruck(h.g, 1e5, d, [0, 0, 0]);
  assert.equal(d.money, before + M.truckFlip);
  h.g.mode.onEaten(h.g, d);
  assert.equal(d.money, before + M.truckFlip + M.eaten);
  // A hunter's assist
  const money = [a.money, c.money];
  a.st = 'alive'; a.hp = 100;
  damage(h.g, b, 5, { by: c, w: 'ak' });
  h.kill(b, a, 'ak');
  assert.deepEqual([a.money - money[0], c.money - money[1], c.assists], [T.killMoney, T.assistMoney, 1]);
  const m = d.money;
  h.g.match.endsAt = h.g.now; h.step(T.roundEndTime + 1.6);
  assert.equal(h.g.match.round, 2);
  assert.equal(d.money, m + M.round);
  d.arms = ['axe'];
  h.step(T.prepTime + 30 + T.roundEndTime + T.halftime + 1.5);
  assert.equal(h.g.match.half, 2);
  assert.equal(a.money, M.start); assert.deepEqual(d.arms, ['machete']);
  assert.ok(h.players.every((p) => h.g.mode.bountyOf(h.g, p) === 0), 'a new half, a new list');
  assert.deepEqual(h.errors, []);
});

test('a lost connection and a new round put everything away', () => {
  const { h, b, hold } = duel('wolf', ['chainsaw', 'pitchfork'], 4);
  h.msg(b, { t: 'saw', on: true });
  h.room.disconnect(b, b.sock);
  assert.equal(b.saw, null);
  h.room.join(h.players[0].sock && Object.assign(Object.create(Object.getPrototypeOf(h.players[0].sock)), { msgs: [], raw: [], decoder: { decode: () => null }, readyState: 1, bufferedAmount: 0 }), 'P2', b.token);
  assert.deepEqual(b.arms, ['chainsaw', 'pitchfork']);
  h.step(0.1);
  h.msg(b, { t: 'toss', o: b.pos, d: N });
  assert.ok(b.fork);
  h.g.match.endsAt = h.g.now; h.step(0.1);
  assert.ok(!b.fork);
  hold('chainsaw');
  h.step(T.roundEndTime + 0.1);
  assert.equal(b.saw, null);
  assert.deepEqual(h.errors, []);
});

test('events: none in the first round, a new one in each later round', () => {
  const h = setup(2, { roundsPerHalf: 5, roundTime: 30 });
  h.start();
  h.step(0.1);
  assert.equal(h.players[0].sock.last('R').event, null);
  let last = null;
  const seen = new Set();
  for (let r = 2; r <= 5; r++) {
    h.g.match.endsAt = h.g.now; h.step(0.1);
    h.g.match.endsAt = h.g.now; h.step(0.1);
    h.g.match.endsAt = h.g.now; h.step(0.2);
    const { event, round } = h.players[0].sock.last('R');
    assert.equal(round, r);
    assert.notEqual(event.id, last);
    assert.equal(event.name, EVENTS[event.id].name);
    seen.add(last = event.id);
  }
  assert.ok(seen.size > 1);
});

/** Starts round 2 with the given event. */
function withEvent(id) {
  const h = setup(2);
  h.start();
  const i = Object.keys(EVENTS).indexOf(id);
  h.room.game.random = () => (i + 0.5) / Object.keys(EVENTS).length;
  for (let k = 0; k < 3; k++) { h.g.match.endsAt = h.g.now; h.step(0.1); }
  assert.equal(h.g.match.event.id, id);
  return h;
}

test('event: one golden duck, sold for three times the price', () => {
  const h = withEvent('goldduck'), [a] = h.players;
  const gold = [...h.g.wildlife.values()].filter((w) => w.gold);
  assert.equal(gold.length, 1);
  assert.equal(gold[0].species, 'duck');
  h.step(0.1);
  assert.ok(a.sock.last('W').list.find((w) => w.id === gold[0].id).gold);
  const c = spawnCarcass(h.g, gold[0]);
  h.step(0.1);
  assert.ok(a.sock.last('C').list.find((x) => x.id === c.id).gold);
  const money = a.money;
  h.g.mode.onSale(h.g, c, a);
  assert.equal(a.money, money + ANIMALS.duck.value * 3);
});

test('event: the sale is for both sides', () => {
  const h = withEvent('sale'), [a, b] = h.players;
  a.money = b.money = 1000;
  h.msg(a, { t: 'buy', kind: 'weapon', id: 'smg' });
  h.msg(b, { t: 'buy', kind: 'arm', id: 'axe' });
  assert.equal(a.money, 1000 - WEAPONS.smg.price * 0.6);
  assert.equal(b.money, 1000 - W.axe.price * 0.6);
  assert.equal(priceOf(100, null), 100);
});

test('malformed arm messages change nothing', () => {
  const { h, a, b } = duel('wolf', ['chainsaw', 'pitchfork', 'pan']);
  const junk = [undefined, null, NaN, Infinity, -1, '', 'x', '__proto__', 'machete', [], {}, [1, 2], [null, null, null], [0, 0, 0], true, 1e300];
  for (const p of [a, b]) for (const t of ['wind', 'swing', 'saw', 'block', 'toss', 'buy', 'sell', 'shoot']) for (const v of junk) {
    h.msg(p, { t, w: v, o: v, d: v, c: v, on: v, slot: v, id: v, kind: 'arm', arm: v });
    h.msg(p, { t, w: 'pitchfork', o: [0, 0, 0], d: v, c: v, on: v, kind: v });
  }
  h.step(1);
  assert.ok([a.hp, b.hp, a.money, b.money, b.fuel].every(Number.isFinite));
  assert.deepEqual(h.errors, []);
});

// --- balance ---

/** Seconds from the first key press until hp is gone, or Infinity. */
export function armTime(id, species, hp) {
  const w = W[id], g = ANIMAL_GRIP[species];
  if (id === 'natural') { const a = ANIMALS[species].atk; return (Math.ceil(hp / a.dmg) - 1) * a.cooldown; }
  if (w.type === 'chain') { const t = w.spinup + (Math.ceil(hp / Math.round(w.dps * w.tick * g)) - 1) * w.tick; return t > w.fuel ? Infinity : t; }
  if (w.type === 'ranged') {
    const n = Math.ceil(hp / Math.round(w.dmg * w.pellets * g * (id === 'sawnoff' ? 0.8 : 0.75))); // not everything hits
    return (n - 1) * 60 / w.rpm + Math.floor((n - 1) / w.mag) * w.reload;
  }
  let t = w.windup, n = 0;
  for (;;) { hp -= Math.round(w.dmg * g * (w.combo?.[n % w.combo.length] ?? 1)); n++; if (hp <= 0) return t; t += w.cooldown; }
}
/** Seconds a hunter needs to kill an animal; accuracy = share of shots that hit the body. */
const gunTime = (id, species, accuracy) => { const w = WEAPONS[id], n = Math.ceil(ANIMALS[species].hp / (w.dmg * w.pellets * accuracy)); return (n - 1) * 60 / w.rpm + Math.floor((n - 1) / w.mag) * w.reload; };

test('balance: an armed animal in reach wins, on the way there it loses', () => {
  const species = Object.keys(ANIMALS), arms = ANIMAL_WEAPON_IDS;
  if (process.env.TTK) {
    for (const hp of [100, 125, 150]) { console.log(`hunter ${hp} hp`, species.join(' ')); for (const id of arms) console.log(id.padEnd(10), species.map((s) => armTime(id, s, hp).toFixed(2)).join('  ')); }
    console.log('guns, half of the shots hit'); for (const id of ['pistol', 'smg', 'pump', 'ak', 'm4', 'hunting', 'lmg']) console.log(id.padEnd(10), species.map((s) => gunTime(id, s, 0.5).toFixed(2)).join('  '));
  }
  for (const s of species) {
    for (const id of arms.slice(1)) {
      const t = armTime(id, s, 100);
      assert.ok(t <= 3.2, `${s} ${id}: ${t}`);
      if (s !== 'bear' && id !== 'nailgun') assert.ok(t >= 0.3, `${s} ${id} gives no chance: ${t}`);
      assert.ok(armTime(id, s, 150) >= t);
    }
    assert.ok(armTime('machete', s, 100) < armTime('natural', s, 100) || s === 'bear', `${s} is better off with a machete`);
    // Sprinting over 30 m of open ground costs more than a rifle needs, except for a bear: that takes two hunters.
    const way = 30 / (ANIMALS[s].sprint * 1);
    assert.ok(gunTime('ak', s, s === 'bear' ? 1 : 0.5) < way + armTime('machete', s, 100), s);
  }
  // Money: a second weapon at once, a chainsaw or a sawn-off by round 2 or 3.
  assert.ok(M.start >= W.bat.price);
  assert.ok(M.start + 2 * M.round >= W.chainsaw.price);
  assert.ok(M.start + M.round + M.kill + 100 >= W.chainsaw.price);
  assert.ok(M.start + 2 * M.round + M.kill + 100 >= W.sawnoff.price);
});
