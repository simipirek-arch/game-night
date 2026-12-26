import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, FakeSocket } from './fixtures.js';
import { ANIMALS, HUNTER, TEAM_MODE as T, TRUCK, UPGRADES, WEAPONS } from '../shared/defs.js';

const near = (a, b, e = 0.05) => assert.ok(Math.abs(a - b) <= e, `${a} is not close to ${b}`);
const phase = (h) => h.g.match.phase;

test('lobby: teams are balanced, only the host starts and sets', () => {
  const h = setup(3, { roundTime: 60 });
  const [a, b, c] = h.players;
  assert.deepEqual([a.team, b.team, c.team], ['A', 'B', 'A']);
  assert.equal(h.room.settings.roundTime, 60);
  h.msg(b, { t: 'start' });
  assert.equal(h.g, null);
  assert.ok(b.sock.last('err').m);
  h.msg(c, { t: 'team', team: 'B' });
  assert.equal(a.sock.last('lobby').players[2].team, 'B');
  h.start();
  const types = b.sock.msgs.map((m) => m.t);
  assert.ok(types.indexOf('game') < types.indexOf('R'));
  assert.equal(b.sock.events('spawn').length, 3);
});

test('full match: prep, live, half swap, end, back to the lobby', () => {
  const h = setup(2, { roundTime: 30, roundsPerHalf: 2 });
  const [a, b] = h.players;
  h.start();
  assert.equal(phase(h), 'prep');
  assert.equal(a.role, 'hunter');
  assert.equal(b.role, 'animal');
  h.kill(b, a);
  assert.equal(b.st, 'alive', 'nobody is hurt in prep');
  h.step(T.prepTime + 0.1);
  assert.equal(phase(h), 'live');
  h.clearWild();
  a.money = 5000;
  h.msg(a, { t: 'act', a: 'exit' });
  h.put(a, 0, 45);
  h.msg(a, { t: 'buy', kind: 'weapon', id: 'ak' });
  h.msg(a, { t: 'buy', kind: 'upgrade', id: 'armor' });
  assert.deepEqual(a.guns, ['pistol', 'ak']);
  h.step(30.1);
  assert.equal(phase(h), 'roundEnd');
  assert.ok(a.sock.last('R').reason);
  h.step(T.roundEndTime);
  assert.equal(h.g.match.round, 2);
  assert.deepEqual(a.guns, ['pistol', 'ak'], 'guns last for the half');
  h.g.match.score.A = 7;
  h.step(T.prepTime + 30 + T.roundEndTime + 0.3);
  assert.equal(phase(h), 'halftime');
  h.step(T.halftime + 0.1);
  assert.equal(h.g.match.half, 2);
  assert.equal(b.role, 'hunter');
  assert.equal(b.money, T.startMoney);
  assert.equal(a.role, 'animal');
  assert.deepEqual(a.guns, ['pistol']);
  assert.equal(h.g.truck.up.armor, 0);
  h.step(2 * (T.prepTime + 30 + T.roundEndTime) + 0.5);
  assert.equal(phase(h), 'matchEnd');
  assert.equal(a.sock.last('R').winner, 'A');
  h.step(T.matchEndTime + 0.1);
  assert.equal(h.g, null);
  assert.equal(a.sock.last('lobby').state, 'lobby');
  h.start();
  assert.equal(phase(h), 'prep');
  assert.equal(a.role, 'hunter');
  assert.deepEqual(h.errors, []);
});

test('shots: damage, falloff, headshots, rate limit, ownership', () => {
  const h = setup(2);
  const [a, b] = h.players;
  h.live();
  h.put(a, 0, 0);
  h.put(b, 0, -5);
  b.hp = b.maxHp = 1000;
  h.shoot(a, b);
  assert.equal(b.hp, 976);
  h.step(1);
  h.shoot(a, b, 'pistol', { hits: [{ id: b.id, part: 'head', n: 1 }] });
  assert.equal(b.hp, 976 - 60);
  h.step(1);
  h.put(b, 0, -61);
  h.shoot(a, b);
  assert.equal(b.hp, 916 - Math.round(24 * 0.6));
  h.shoot(a, b, 'awp');
  assert.equal(b.hp, 902, 'not owned');
  h.step(1);
  for (let i = 0; i < 50; i++) h.shoot(a, b);
  assert.ok(b.hp > 902 - 24 * 6, 'rate limited');
  a.guns.push('double'); a.ammo.double = 10; a.up.dmg = 2;
  h.put(b, 0, -5);
  const before = b.hp;
  h.shoot(a, b, 'double', { hits: [{ id: b.id, part: 'body', n: 99 }] });
  assert.equal(before - b.hp, Math.round(13 * 12 * 1.3), 'pellets are capped');
  h.step(0.05);
  assert.ok(b.sock.events('shot').length > 3);
});

test('kill, carcass, respawn as another species, sale, wipe', () => {
  const h = setup(2, { animalLives: 2 });
  const [a, b] = h.players;
  h.live();
  const money = a.money;
  h.put(b, 0, -5);
  h.kill(b, a, 'pistol');
  assert.equal(b.st, 'dead');
  assert.equal(b.lives, 1);
  assert.equal(a.money, money + T.killMoney);
  assert.equal(h.g.match.score.A, T.killPoints);
  const [c] = h.g.carcasses.values();
  assert.equal(c.wild, false);
  h.msg(b, { t: 'species', s: 'bear' });
  h.step(T.respawnTime + 0.1);
  assert.equal(b.st, 'alive');
  assert.equal(b.species, 'bear');
  assert.equal(b.hp, ANIMALS.bear.hp);

  h.put(a, c.pos[0], c.pos[2]);
  h.msg(a, { t: 'act', a: 'pickup', id: c.id });
  assert.equal(a.carry, c.id);
  h.put(a, 0, 45);
  h.step(0.1);
  assert.equal(a.carry, null);
  assert.equal(h.g.carcasses.size, 0);
  assert.equal(a.money, money + T.killMoney + ANIMALS.rabbit.value);
  assert.equal(h.g.match.score.A, T.killPoints + T.salePoints);
  assert.equal(a.sold, 1);

  h.kill(b, a, 'pistol');
  h.step(0.1);
  assert.equal(phase(h), 'roundEnd');
  assert.equal(h.g.match.score.A, 2 * T.killPoints + T.salePoints + T.wipeBonus);
});

test('down, revive, bleed out, round end when all hunters are out', () => {
  const h = setup(4);
  const [a, b, c] = h.players; // a, c hunt
  h.live();
  h.put(a, 0, 0); h.put(c, 1, 0); h.put(b, 0, -30);
  h.kill(c, b, 'wolf');
  assert.equal(c.st, 'down');
  h.msg(a, { t: 'hold', k: 'revive', id: c.id, on: true });
  h.step(1);
  h.msg(a, { t: 'hold', k: 'revive', on: false });
  h.step(HUNTER.reviveTime);
  assert.equal(c.st, 'down', 'cancelled');
  h.msg(a, { t: 'hold', k: 'revive', id: c.id, on: true });
  h.step(HUNTER.reviveTime + 0.1);
  assert.equal(c.st, 'alive');
  assert.equal(c.hp, HUNTER.reviveHp);
  h.step(HUNTER.regenDelay + 2);
  assert.ok(c.hp > HUNTER.reviveHp + 5, 'regenerates');
  h.kill(c, b, 'wolf');
  h.step(HUNTER.bleedTime + 0.1);
  assert.equal(c.st, 'dead');
  assert.equal(b.kills, 1);
  assert.equal(phase(h), 'live');
  h.kill(a, b, 'wolf');
  h.step(0.1);
  assert.equal(phase(h), 'roundEnd');
  assert.equal(a.sock.last('R').winner, 'B');
  assert.equal(b.kills, 2);
});

test('friendly fire is halved, animals do not hurt each other', () => {
  const h = setup(4);
  const [a, b, c, d] = h.players;
  h.live();
  h.put(a, 0, 0); h.put(c, 0, -5);
  h.shoot(a, c);
  assert.equal(c.hp, 88);
  h.put(b, 20, -30); h.put(d, 20, -31.5);
  h.msg(b, { t: 'atk', k: 'primary', o: [0, 0, 0], d: [0, 0, -1] });
  assert.equal(d.hp, d.maxHp);
});

test('bites, pounces and kicks', () => {
  const h = setup(2);
  const [a, b] = h.players;
  h.msg(b, { t: 'species', s: 'wolf' });
  h.start();
  h.msg(b, { t: 'species', s: 'wolf' });
  h.step(T.prepTime + 0.1);
  h.clearWild();
  assert.equal(b.species, 'wolf');
  h.put(a, 0, 0); h.put(b, 0, 2);
  h.msg(b, { t: 'atk', k: 'primary', o: [0, 1, 2], d: [0, 0, 1] });
  assert.equal(a.hp, 100, 'facing away');
  h.step(1);
  h.msg(b, { t: 'atk', k: 'primary', o: [0, 1, 2], d: [0, 0, -1] });
  assert.equal(a.hp, 70);
  h.msg(b, { t: 'atkhit', k: 'pounce', id: a.id });
  assert.equal(a.hp, 70, 'no pounce in progress');
  h.msg(b, { t: 'atk', k: 'ability', o: [0, 1, 2], d: [0, 0, -1] });
  h.msg(b, { t: 'atkhit', k: 'pounce', id: a.id });
  h.msg(b, { t: 'atkhit', k: 'pounce', id: a.id });
  assert.equal(a.hp, 30, 'counts once');
  h.msg(a, { t: 'atk', k: 'kick', o: [0, 1.6, 0], d: [0, 0, 1] });
  assert.equal(b.hp, ANIMALS.wolf.hp - HUNTER.kick.dmg);
  h.step(0.05);
  assert.ok(b.sock.events('push').some((e) => e.id === b.id));
});

test('projectiles: launcher, dynamite fuse, mine, remote charge, bolt', () => {
  const h = setup(2);
  const [a, b] = h.players;
  h.live();
  const fire = (w, d = [0, 0, -1]) => h.msg(a, { t: 'shoot', w, o: [a.pos[0], 1.6, a.pos[2]], d: [d] });
  for (const id of ['ducknade', 'dynamite', 'mine', 'c4', 'crossbow']) { a.guns.push(id); a.ammo[id] = 20; }
  h.put(a, -40, 0); h.put(b, -40, -10);
  a.hp = a.maxHp = b.hp = b.maxHp = 5000; // both survive the blasts
  const lost = () => { const l = b.maxHp - b.hp; b.hp = b.maxHp; return l; };

  fire('ducknade', [0, -0.1, -1]);
  h.step(0.6);
  assert.ok(lost() > 60);
  fire('crossbow', [0, -0.1, -1]);
  h.step(0.3);
  assert.ok(lost() >= WEAPONS.crossbow.dmg);
  assert.equal(h.g.projectiles.size, 0);
  fire('dynamite');
  h.step(2.4);
  assert.equal(h.g.projectiles.size, 1);
  h.step(0.4);
  assert.equal(h.g.projectiles.size, 0);
  lost();
  for (let i = 0; i < 5; i++) { fire('mine'); h.step(1.5); }
  assert.equal(h.g.projectiles.size, 3, 'at most three mines');
  h.step(2);
  const [m] = h.g.projectiles.values();
  h.put(b, m.pos[0], m.pos[2] - 1);
  h.step(0.1);
  assert.ok(lost() > 100);
  h.g.projectiles.clear();
  h.put(b, -40, -5);
  fire('c4');
  h.step(1.5);
  assert.equal(h.g.projectiles.size, 1);
  h.msg(a, { t: 'detonate' });
  assert.ok(lost() > 100);
  assert.equal(h.g.projectiles.size, 0);
});

test('shop: range, prices, upgrades', () => {
  const h = setup(2);
  const [a, b] = h.players;
  h.start();
  h.msg(a, { t: 'buy', kind: 'weapon', id: 'awp' });
  assert.ok(a.sock.last('err'), 'too expensive');
  a.money = 10000;
  h.msg(a, { t: 'buy', kind: 'upgrade', id: 'vest' });
  assert.equal(a.maxHp, 125);
  assert.equal(a.hp, 125);
  for (let i = 0; i < 5; i++) h.msg(a, { t: 'buy', kind: 'upgrade', id: 'armor' });
  assert.equal(h.g.truck.maxHp, Math.round(TRUCK.hp * (1 + 2 * UPGRADES.armor.step)));
  assert.equal(a.money, 10000 - 500 - 500 - 900);
  b.money = 10000;
  h.msg(b, { t: 'buy', kind: 'weapon', id: 'ak' });
  assert.equal(b.guns.length, 1, 'animals do not shop');
  h.step(T.prepTime + 0.1);
  h.put(a, 0, 0);
  h.msg(a, { t: 'buy', kind: 'weapon', id: 'ak' });
  assert.equal(a.guns.length, 1, 'too far');
  h.msg(a, { t: 'buy', kind: 'weapon', id: 'constructor' });
});

test('truck: seats, driving, cargo, bumps, running over, flip and righting', () => {
  const h = setup(4);
  const [a, b, c] = h.players;
  h.live();
  const t = h.g.truck;
  h.put(a, t.pos[0] - 2, t.pos[2]); h.put(c, t.pos[0] + 2, t.pos[2]); h.put(b, 0, -30);
  h.msg(a, { t: 'act', a: 'enter', seat: 0 });
  h.msg(c, { t: 'act', a: 'enter', seat: 0 });
  assert.deepEqual([a.seat, c.seat], [0, 1], 'a taken seat falls back to a free one');
  assert.equal(t.owner, a.id);
  const drive = (p, v = [0, 0, 0], b = 0) => h.msg(a, { t: 'tr', p, y: 0, x: 0, r: 0, v, st: 0, b });
  drive([0, 0, 0]);
  h.step(0.05);
  near(a.pos[0], TRUCK.seats[0].pos[0]);
  h.msg(c, { t: 'tr', p: [50, 0, 50], y: 0, x: 0, r: 0, v: [0, 0, 0], st: 0, b: 0 });
  assert.equal(t.pos[0], 0, 'only the owner moves it');

  // A thrown carcass lands in the bed, a hard bump throws it out, rails keep it.
  const cargo = () => {
    b.st = 'alive';
    b.hp = 1;
    h.put(b, 0, 1.5, 2);
    h.kill(b, a);
    b.st = 'spectate'; b.lives = 5;
    const body = [...h.g.carcasses.values()].at(-1);
    body.pos = [0, 2.6, 1.5]; body.vel = [0, 0, 0];
    for (let i = 0; i < 20 && body.where === 'ground'; i++) { drive([0, 0, 0]); h.step(0.05); }
    return body;
  };
  const body = cargo();
  assert.equal(body.where, 'bed');
  drive([0, 0, 0], [0, 0, 0], TRUCK.bumpEject + 1);
  assert.equal(body.where, 'ground');
  h.step(0.05);
  assert.equal(a.sock.events('eject').length, 1);
  t.up.rails = 1;
  const second = cargo();
  drive([0, 0, 0], [0, 0, 0], 20);
  assert.equal(second.where, 'bed');

  // Running over
  b.st = 'alive'; b.hp = b.maxHp = 1000;
  h.put(b, 0, -3);
  drive([0, 0, 0.1], [0, 0, -16]);
  h.step(0.05);
  assert.equal(b.hp, 1000 - 10 * TRUCK.runoverDmg);
  assert.deepEqual([a.hp, c.hp], [100, 100]);
  h.put(b, 0, -40);

  // Selling from the bed
  const score = h.g.match.score.A;
  drive([0, 0, 43]);
  h.step(0.05);
  assert.equal(h.g.match.score.A, score + T.salePoints);
  assert.ok(!h.g.carcasses.has(second.id));
  drive([0, 0, 0]);

  // Flip by a charging boar
  b.species = 'boar'; b.fire = {};
  h.put(b, 0, 4);
  t.hp = 100;
  h.msg(b, { t: 'atk', k: 'ability', o: [0, 1, 4], d: [0, 0, -1] });
  h.msg(b, { t: 'atkhit', k: 'charge', id: 'truck' });
  assert.ok(t.flipped);
  assert.deepEqual(t.seats, [null, null, null, null]);
  assert.deepEqual([a.seat, c.seat, t.owner], [null, null, null]);
  h.put(b, 0, -40);
  h.msg(a, { t: 'act', a: 'enter', seat: 0 });
  assert.equal(a.seat, null, 'cannot board a flipped truck');
  h.step(1);
  h.put(a, t.pos[0] + 2, t.pos[2]);
  h.msg(a, { t: 'hold', k: 'right', on: true });
  h.step(TRUCK.rightTime + 0.1);
  assert.equal(t.flipped, false);
  assert.equal(t.hp, TRUCK.hp * TRUCK.rightHp);
  assert.deepEqual(h.errors, []);
});

test('wolf steals from the bed and eats', () => {
  const h = setup(2);
  const [a, b] = h.players;
  h.live();
  h.g.truck.pos = [0, 0, 0];
  h.kill(b, a);
  const [c] = h.g.carcasses.values();
  Object.assign(c, { where: 'bed', slot: 0 });
  h.msg(b, { t: 'species', s: 'wolf' });
  h.step(T.respawnTime + 0.1);
  h.put(b, 0, 4);
  h.msg(b, { t: 'act', a: 'steal', id: c.id });
  assert.equal(b.carry, c.id);
  const { lives } = b;
  h.step(T.eatTime + 0.1);
  assert.equal(b.lives, lives + 1);
  assert.equal(b.carry, null);
  assert.equal(h.g.carcasses.size, 0);
  assert.equal(a.sock.events('stolen').length, 1);
  assert.equal(a.sock.events('eaten').length, 1);
});

test('solo player goes through a whole match', () => {
  const h = setup(1, { roundTime: 30, roundsPerHalf: 1 });
  const [a] = h.players;
  h.start();
  assert.equal(h.g.wildlife.size, T.wildlife);
  h.step(T.prepTime + 5);
  assert.equal(phase(h), 'live');
  const [w] = h.g.wildlife.values();
  const { money } = a;
  h.kill(w, a);
  assert.equal(a.money, money + T.wildKillMoney);
  h.step(26 + T.roundEndTime + T.halftime + 1);
  assert.equal(h.g.match.half, 2);
  assert.equal(a.role, 'animal');
  h.step(T.prepTime + 30 + T.roundEndTime + T.matchEndTime + 1);
  assert.equal(h.g, null);
  assert.deepEqual(h.errors, []);
});

test('wildlife: rabbits run away, bears attack', () => {
  const h = setup(1);
  const [a] = h.players;
  h.live();
  h.g.wildQueue = [0];
  h.step(0.05);
  const [w] = h.g.wildlife.values();
  const place = (species, z) => Object.assign(w, { species, hp: 300, mood: 'idle', moodUntil: 0, thinkAt: 0, pos: [-40, 0, z], vel: [0, 0, 0] });
  h.put(a, -40, 0);
  place('rabbit', -6);
  h.step(2);
  assert.ok(Math.hypot(w.pos[0] + 40, w.pos[2]) > 12);
  place('bear', -5);
  h.step(4);
  assert.ok(a.hp < 100);
  assert.ok(a.sock.events('atk').length > 0);
});

test('disconnects: seat freed, cargo dropped, host passed, token returns the player', () => {
  const h = setup(4);
  const [a, b, c] = h.players;
  h.live();
  h.kill(b, a);
  const [body] = h.g.carcasses.values();
  h.put(c, body.pos[0], body.pos[2]);
  h.msg(c, { t: 'act', a: 'pickup', id: body.id });
  h.room.disconnect(c, c.sock);
  assert.equal(body.where, 'ground');
  const t = h.g.truck;
  h.put(a, t.pos[0], t.pos[2] + 3);
  h.msg(a, { t: 'act', a: 'enter', seat: 0 });
  a.money = 777;
  h.room.disconnect(a, a.sock);
  assert.deepEqual(t.seats, [null, null, null, null]);
  assert.equal(t.owner, null);
  assert.equal(h.room.host, a.id, 'the host may come back');
  h.step(5);
  assert.equal(phase(h), 'live', 'nobody on the hunting side: the round runs its time');
  assert.ok(!b.sock.last('S').a.some((r) => r[0] === a.id));
  const sock = new FakeSocket();
  assert.equal(h.room.join(sock, 'x', a.token).player, a);
  assert.equal(a.money, 777);
  assert.deepEqual(sock.msgs.slice(0, 4).map((m) => m.t), ['welcome', 'lobby', 'game', 'R']);
  assert.ok(sock.events('spawn').length);
  h.step(61);
  assert.equal(h.room.players.size, 3, 'the slot of c expired');
  assert.deepEqual(h.errors, []);
});

test('disconnecting in every phase leaves a working room', () => {
  for (const at of [1, 16, 30, 47, 53, 65, 80]) {
    const h = setup(4, { roundTime: 30, roundsPerHalf: 1 });
    h.start();
    h.step(at);
    for (const p of h.players.slice(0, 3)) h.room.disconnect(p, p.sock);
    h.step(1);
    h.room.join(new FakeSocket(), 'back', h.players[0].token);
    h.room.join(new FakeSocket(), 'new', null);
    h.step(200);
    assert.deepEqual(h.errors, []);
    assert.equal(h.g, null);
  }
});

test('joining mid-game: animals at once, hunters next round', () => {
  const h = setup(3);
  h.live();
  const late = h.room.join(new FakeSocket(), 'Late', null).player;
  assert.equal(late.team, 'B');
  assert.equal(late.st, 'alive');
  const hunter = h.room.join(new FakeSocket(), 'Late', null).player;
  assert.equal(hunter.name, 'Late 2');
  assert.equal(hunter.role, 'hunter');
  assert.equal(hunter.st, 'spectate');
  h.kill(h.players[0]); h.kill(h.players[2]);
  h.step(0.1);
  assert.equal(phase(h), 'roundEnd', 'a spectator does not keep the round alive');
  h.step(T.roundEndTime + 1.6);
  assert.equal(hunter.st, 'alive');
});

test('an abandoned game pauses and goes on when somebody returns', () => {
  const h = setup(1);
  h.live();
  const [a] = h.players, { tick } = h.g;
  h.room.disconnect(a, a.sock);
  h.step(10);
  assert.equal(h.g.tick, tick);
  h.room.join(new FakeSocket(), 'x', a.token);
  h.step(1);
  assert.equal(h.g.tick, tick + 20);
  assert.equal(phase(h), 'live');
});

test('room is capped at 8 and dies after two empty minutes', () => {
  const h = setup(8);
  assert.match(h.room.join(new FakeSocket(), 'x', null).error, /plná/);
  h.room.disconnect(h.players[3], h.players[3].sock);
  assert.ok(h.room.join(new FakeSocket(), 'x', null).player, 'a dropped slot is given away when full');
  for (const p of [...h.room.players.values()]) h.room.disconnect(p, p.sock);
  h.clock.ms += 119_000;
  assert.equal(h.room.step(), true);
  h.clock.ms += 2_000;
  assert.equal(h.room.step(), false);
});

test('malformed messages change nothing', () => {
  const h = setup(2);
  const [a, b] = h.players;
  h.live();
  const junk = [undefined, null, NaN, Infinity, -1, 1e300, '', 'x', '__proto__', 'constructor', [], {}, [1, 2], [null, null, null], [1e9, 'a', 0], true, { id: {} }, [{}], [[[]]]];
  const keys = ['p', 'v', 'y', 'x', 'f', 'w', 'o', 'd', 'hits', 'k', 'id', 'a', 'seat', 'on', 'kind', 's', 'm', 'c', 'r', 'st', 'b', 'team', 'settings', 'map', 'roundTime'];
  const types = ['s', 'tr', 'shoot', 'detonate', 'reload', 'atk', 'atkhit', 'act', 'hold', 'buy', 'species', 'quack', 'chat', 'ping', 'team', 'settings', 'start', 'nonsense', '__proto__', 5, null];
  let i = 0;
  for (const t of types) for (const v of junk) for (const p of [a, b]) {
    const m = { t };
    for (const k of keys) m[k] = junk[(i++ * 7) % junk.length];
    h.msg(p, m);
    h.msg(p, { t, ...Object.fromEntries(keys.map((k) => [k, v])) });
  }
  for (const act of ['pickup', 'steal', 'throw', 'enter', 'exit', 'drop']) for (const v of junk) h.msg(a, { t: 'act', a: act, id: v, d: v, seat: v });
  for (const k of ['primary', 'ability', 'kick']) for (const v of junk) { h.msg(a, { t: 'atk', k, o: v, d: v }); h.msg(b, { t: 'atk', k, o: v, d: v }); }
  for (const v of junk) h.msg(a, { t: 'shoot', w: 'pistol', o: [0, 1, 0], d: [[0, 0, -1]], hits: [{ id: v, part: v, n: v }, v] });
  h.step(1);
  for (const p of h.players) {
    assert.ok([...p.pos, ...p.vel, p.yaw, p.hp, p.money].every(Number.isFinite));
  }
  assert.ok(h.g.truck.pos.every(Number.isFinite));
  assert.deepEqual(h.errors, []);
});
