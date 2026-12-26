// Bots as players, the special weapons and the behaviour of wildlife.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ANIMALS, BOSS, HUNTER, MAX_PLAYERS, TEAM_MODE as T, WEAPONS, WILD, ANIMAL_IDS, F } from '../shared/defs.js';
import { wakeBoss, wildRow } from '../server/ai.js';
import { navOf } from '../server/nav.js';
import { spawnCarcass } from '../server/carcasses.js';
import { FakeSocket, setup, testWorld } from './fixtures.js';

const moods = (p) => p.sock.events('mood').map((e) => e.k);
/** A running round with only the given wild animals, all of them calm. */
function wild(list, players = 1) {
  const h = setup(players);
  h.live();
  h.g.bossAt = Infinity;
  h.g.thiefAt = Infinity;
  const made = list.map(([species, x, z]) => {
    h.g.wildQueue = [0];
    const known = new Set(h.g.wildlife.keys());
    h.step(0.05);
    const w = [...h.g.wildlife.values()].find((q) => !known.has(q.id));
    Object.assign(w, { species, hp: ANIMALS[species].hp, mood: 'idle', moodUntil: 0, thinkAt: 0, pos: [x, 0, z], vel: [0, 0, 0], home: [x, 0, z], readyAt: 0, way: null });
    return w;
  });
  h.g.wildQueue = [];
  return { h, a: h.players[0], b: h.players[1], w: made };
}

test('bots: added and removed by the host, at most eight players, only in the lobby', () => {
  const h = setup(2), [a, b] = h.players;
  h.msg(b, { t: 'bot', team: 'A', add: true });
  assert.equal(h.room.players.size, 2);
  h.msg(a, { t: 'bot', team: 'X', add: true });
  for (let i = 0; i < 9; i++) h.msg(a, { t: 'bot', team: i % 2 ? 'A' : 'B', add: true });
  assert.equal(h.room.players.size, MAX_PLAYERS);
  const rows = a.sock.last('lobby').players;
  assert.equal(rows.filter((p) => p.bot).length, 6);
  assert.equal(new Set(rows.map((p) => p.name)).size, 8);
  assert.ok(rows.filter((p) => p.bot).every((p) => p.name.startsWith('Bot ')));
  h.msg(a, { t: 'bot', team: 'A', add: false });
  assert.equal(h.room.players.size, 7);
  h.msg(a, { t: 'settings', botLevel: 'hard' });
  assert.equal(h.room.settings.botLevel, 'hard');
  h.msg(a, { t: 'settings', botLevel: '__proto__' });
  assert.equal(h.room.settings.botLevel, 'hard');
  h.start();
  h.msg(a, { t: 'bot', team: 'A', add: true });
  assert.equal(h.room.players.size, 7);
  assert.equal(a.sock.last('R').players.filter((p) => p.bot).length, 5);
});

test('bots: a person takes the place of a bot in a full room, with everything it has', () => {
  const h = setup(1), [a] = h.players;
  for (let i = 0; i < 7; i++) h.msg(a, { t: 'bot', team: i % 2 ? 'A' : 'B', add: true });
  h.live();
  h.step(3);
  const before = [...h.room.players.values()].filter((p) => p.bot).map((p) => ({ id: p.id, money: p.money, role: p.role }));
  const sock = new FakeSocket(), { player } = h.room.join(sock, 'Nový', null);
  assert.equal(h.room.players.size, 8);
  assert.equal(player.bot, false);
  assert.equal(player.name, 'Nový');
  const old = before.find((p) => p.id === player.id);
  assert.deepEqual([player.money >= old.money, player.role], [true, old.role]);
  assert.ok(sock.last('R').players.find((p) => p.id === player.id));
  assert.equal(sock.events('spawn').at(-1)?.id, player.id);
  const pos = [...player.pos];
  h.step(1);
  assert.deepEqual(player.pos, pos); // nobody else moves it now
  assert.equal(h.room.join(new FakeSocket(), 'Druhý', sock.last('welcome').token).player, player);
  assert.deepEqual(h.errors, []);
});

test('bots: they do not keep an abandoned room alive and never become the host', () => {
  const h = setup(2), [a, b] = h.players;
  h.msg(a, { t: 'bot', team: 'A', add: true });
  h.start();
  h.room.disconnect(a, a.sock, true);
  assert.equal(h.room.host, b.id);
  h.room.disconnect(b, b.sock);
  const { tick } = h.g;
  h.step(5);
  assert.equal(h.g.tick, tick); // paused
  h.clock.ms += 200_000;
  assert.equal(h.room.step(), false);
});

test('bots: a whole match in which both sides fight, revive and sell', () => {
  const h = setup(1, { roundTime: 100, roundsPerHalf: 2 }), [a] = h.players, seen = {};
  for (let i = 0; i < 7; i++) h.msg(a, { t: 'bot', team: i % 2 ? 'A' : 'B', add: true });
  h.start();
  let bots = [];
  while (h.g && h.g.match.phase !== 'matchEnd') { h.step(1); if (h.g) bots = [...h.g.players.values()].filter((p) => p.bot); for (const p of bots) assert.ok(p.pos.every(Number.isFinite)); }
  for (const t of ['kill', 'down', 'revive', 'sold', 'bought', 'dmg', 'atk', 'swing', 'reload']) seen[t] = a.sock.events(t).length;
  assert.deepEqual(h.errors, []);
  for (const [t, n] of Object.entries(seen)) assert.ok(n > 0, `${t} never happened: ${JSON.stringify(seen)}`);
  assert.ok(bots.some((p) => p.kills > 0) && bots.some((p) => p.sold > 0));
});

test('fire: only in reach, burns on, water puts it out, no fire on hunters', () => {
  const h = setup(3), [a, b, c] = h.players, w = WEAPONS.flamer;
  h.live();
  a.slots = ['flamer', null, null, null, null, null]; a.guns = ['flamer']; a.ammo.flamer = 200;
  b.species = 'bear'; b.hp = b.maxHp = 340;
  h.put(a, 0, 0); h.put(b, 0, -8); h.put(c, 0, -3);
  h.shoot(a, b, 'flamer');
  const first = b.hp;
  assert.ok(first < 340 && b.burn);
  h.step(w.burn.time + 0.6);
  assert.equal(b.burn, null);
  assert.ok(Math.abs(first - b.hp - w.burn.dps * w.burn.time) <= w.burn.dps, `${first - b.hp}`);
  assert.equal(a.sock.events('burn').length, 1);
  h.put(b, 0, -25);
  const before = b.hp;
  h.shoot(a, b, 'flamer');
  assert.equal(b.hp, before);
  h.shoot(a, c, 'flamer');
  assert.equal(c.burn, null);
  h.put(b, 0, -8);
  h.step(0.2);
  h.shoot(a, b, 'flamer');
  assert.ok(b.burn);
  h.g.map = { ...h.g.map, waterLevel: 1 };
  h.step(0.05);
  assert.equal(b.burn, null);
  assert.equal(a.sock.events('burn').at(-1).time, 0);
});

test('net and harpoon: the net holds for a while and not twice in a row, the harpoon pulls', () => {
  const h = setup(2), [a, b] = h.players;
  h.live();
  a.guns = ['netgun', 'harpoon']; a.ammo.netgun = 8; a.ammo.harpoon = 8;
  b.species = 'bear'; b.hp = b.maxHp = 340;
  h.put(a, 0, 0); h.put(b, 0, -12);
  const shot = (w) => { h.msg(a, { t: 'shoot', w, o: [0, 1.5, 0], d: [[0, 0.03, -1]] }); h.step(0.9); };
  shot('netgun');
  assert.equal(b.sock.events('root').length, 1);
  assert.equal(b.sock.events('root')[0].time, WEAPONS.netgun.proj.root);
  h.step(1.5);
  shot('netgun');
  assert.equal(b.sock.events('root').length, 1); // immune for a moment
  shot('harpoon');
  const v = b.sock.events('push').at(-1).v;
  assert.ok(v[2] > 10 && v[1] > 0); // towards the shooter
  assert.equal(b.sock.events('pull').length, 1);
  assert.deepEqual(h.errors, []);
});

test('a netted wild duck falls out of the sky and stays there', () => {
  const { h, w: [d] } = wild([['duck', -20, -20]]);
  Object.assign(d, { pos: [-20, 8, -20], mood: 'fly', moodUntil: h.g.now + 1e6, rootUntil: h.g.now + 2000, grounded: false });
  h.step(1.8);
  assert.ok(d.pos[1] < 0.5, `${d.pos[1]}`);
  assert.ok(Math.hypot(d.pos[0] + 20, d.pos[2] + 20) < 0.5);
});

test('time to kill: new guns, and the boss is a job for several hunters', () => {
  const ttk = (id, hp, share) => { const w = WEAPONS[id], shots = Math.ceil(hp / (w.dmg * w.pellets * share)); return (shots - 1) * 60 / w.rpm + Math.floor((shots - 1) / w.mag) * w.reload; };
  for (const id of ['lever', 'tommy', 'flamer', 'harpoon']) {
    const wolf = ttk(id, ANIMALS.wolf.hp, WEAPONS[id].proj ? 1 : 0.7), bear = ttk(id, ANIMALS.bear.hp, WEAPONS[id].proj ? 1 : 0.7);
    assert.ok(wolf >= 0.3 && wolf < 5, `${id} wolf ${wolf}`);
    assert.ok(bear > 0.9 && bear < 18, `${id} bear ${bear}`);
  }
  assert.ok(WEAPONS.musket.dmg < ANIMALS.boar.hp && WEAPONS.musket.reload > 3);
  const alone = ttk('ak', BOSS.hp, 0.6);
  assert.ok(alone > 4 && alone < 20, `${alone}`);
  assert.ok(BOSS.atk.dmg * WILD.biteScale < HUNTER.hp / 2);
});

test('navigation: around a wall, and never through it', () => {
  const nav = navOf(testWorld());
  assert.equal(nav.clear(5, 0, 15, 0), false);
  assert.equal(nav.clear(-30, -30, -10, -30), true);
  const way = nav.path(5, 0, 15, 0);
  assert.ok(way.length > 1);
  assert.deepEqual(way.at(-1), [15, 0]);
  assert.ok(way.some(([, z]) => Math.abs(z) > 9));
});

test('rabbits: a warning to the others, a burrow that bullets do not reach', () => {
  const { h, a, w: [one, two] } = wild([['rabbit', -30, -6], ['rabbit', -30, -20]]);
  h.put(a, -30, 0);
  h.g.random = () => 0.3;
  h.step(1.2);
  assert.ok(moods(a).includes('alert'));
  assert.notEqual(two.mood, 'idle');
  assert.equal(one.special?.type, 'burrow');
  assert.ok(wildRow(one)[6] & F.BURROW);
  const { hp } = one;
  h.shoot(a, one);
  assert.equal(one.hp, hp);
  h.step(WILD.rabbit.dig + 1);
  assert.equal(one.special, null);
  assert.ok(Math.hypot(one.pos[0] + 30, one.pos[2]) > 14);
});

test('a thieving rabbit takes ammunition, whoever shoots it gets it back', () => {
  const { h, a, w: [r] } = wild([['rabbit', -30, 8]]);
  h.put(a, -30, 0); // looks to -z, the rabbit comes from behind
  h.g.wildlife.get(r.id).pos = [-30, 0, 22];
  h.g.thiefAt = 0;
  const { pistol } = a.ammo;
  for (let i = 0; i < 100 && !r.loot; i++) h.step(0.1);
  assert.ok(a.ammo.pistol < pistol);
  assert.equal(a.sock.events('ammo').at(-1).left.pistol, a.ammo.pistol);
  h.kill(r, a);
  assert.equal(a.ammo.pistol, pistol);
});

test('ducks take off together, fly in a formation and bomb whoever hurt them', () => {
  const { h, a, w: ducks } = wild([['duck', -20, -20], ['duck', -22, -21], ['duck', -18, -21]]);
  h.put(a, 0, 50);
  for (const d of ducks) Object.assign(d, { mood: 'fly', moodUntil: h.g.now + 60000 });
  h.g.flock.goal = [40, 0, -20];
  h.step(3);
  const alive = ducks.map((d) => d.pos);
  assert.ok(alive.every((p) => p[1] > 5), JSON.stringify(alive));
  assert.ok(Math.hypot(alive[0][0] - alive[1][0], alive[0][2] - alive[1][2]) < 12);
  h.put(a, alive[0][0], alive[0][2] + 18);
  h.g.match.endsAt = h.g.now + 1e6;
  ducks[0].hp = 45;
  h.msg(a, { t: 'shoot', w: 'pistol', o: a.pos, d: [[0, 0, -1]], hits: [{ id: ducks[0].id, part: 'body', n: 1 }] });
  h.step(8);
  assert.ok(moods(a).includes('rage'));
  assert.ok(a.sock.events('poop').some((e) => e.by >= 100));
});

test('wolves: stalk, howl, attack together, run when wounded', () => {
  const { h, a, w: [one, two] } = wild([['wolf', -30, -10], ['wolf', -33, -12]]);
  h.put(a, -30, 15);
  a.hp = 1000;
  h.step(3);
  assert.equal(h.g.pack.phase, 'stalk');
  assert.ok(moods(a).includes('howl'));
  assert.equal(a.hp, 1000); // still only circling
  h.step(11);
  assert.ok(a.hp < 1000);
  one.hp = 20; one.thinkAt = 0;
  h.step(0.1);
  assert.equal(one.mood, 'retreat');
  assert.ok(two.mood !== 'retreat');
  assert.deepEqual(h.errors, []);
});

test('wolves rob a truck that nobody guards and eat what they carry off', () => {
  const { h, a, w: [wolf] } = wild([['wolf', 12, 25]]);
  h.put(a, -45, -45);
  h.g.wildlife.get(wolf.id).home = [12, 0, 25];
  const c = spawnCarcass(h.g, { species: 'duck', pos: [12, 1, 45], vel: [0, 0, 0], yaw: 0, wild: true });
  Object.assign(c, { where: 'bed', slot: 0 });
  h.g.match.endsAt = h.g.now + 1e6;
  for (let i = 0; i < 150 && wolf.carry === null; i++) h.step(0.1);
  assert.equal(wolf.carry, c.id);
  assert.equal(a.sock.last('C').list[0].by, wolf.id);
  assert.equal(a.sock.events('stolen').at(-1).by, wolf.id);
  h.step(1);
  h.kill(wolf, a);
  assert.equal(c.where, 'ground');
});

test('a boar warns, charges where the hunter stood and is dazed by a wall', () => {
  const { h, a, w: [boar] } = wild([['boar', 4, 0]]);
  h.put(a, 8.5, 0); // in front of the wall at x = 10
  h.step(1);
  assert.equal(boar.mood, 'warn');
  assert.equal(a.hp, 100);
  assert.ok(moods(a).includes('warn'));
  for (let i = 0; i < 40 && boar.mood !== 'charge'; i++) h.step(0.05);
  h.put(a, 8.5, 6); // steps aside
  h.step(1);
  assert.equal(a.hp, 100);
  assert.ok(boar.stunUntil > h.g.now);
  assert.ok(moods(a).includes('stun'));
});

test('boss: announced, tears the cargo out, a shared reward', () => {
  const { h, a, b } = wild([], 3), c = h.players[2];
  const w = wakeBoss(h.g);
  assert.equal(w.hp, BOSS.hp);
  h.step(0.1);
  assert.ok(a.sock.events('msg').some((e) => e.m.includes(BOSS.name)));
  assert.equal(a.sock.last('W').list.at(-1).boss, true);
  h.put(a, -45, -45); h.put(c, -45, -40); h.put(b, 45, -45);
  const bag = spawnCarcass(h.g, { species: 'duck', pos: [12, 1, 45], vel: [0, 0, 0], yaw: 0, wild: true });
  Object.assign(bag, { where: 'bed', slot: 0 });
  Object.assign(w, { pos: [12, 0, 30], vel: [0, 0, 0], thinkAt: 0 });
  for (let i = 0; i < 100 && bag.where === 'bed'; i++) h.step(0.1);
  assert.equal(bag.where, 'ground');
  const money = [a.money, c.money], score = h.g.match.score[h.g.match.hunters];
  h.kill(w, a);
  assert.equal(c.money - money[1], BOSS.reward / 2);
  assert.equal(a.money - money[0], BOSS.reward / 2 + T.wildKillMoney);
  assert.equal(h.g.match.score[h.g.match.hunters] - score, BOSS.points + T.wildKillPoints);
  assert.deepEqual(h.g.wildQueue, []); // no second one
});

test('the howl of a wolf player sends the wildlife at the nearest hunter', () => {
  const { h, a, b, w: [boar] } = wild([['boar', -30, -25]], 2);
  h.put(a, -30, 5);
  b.species = 'wolf';
  h.put(b, -30, -30); b.flags = F.GROUND;
  h.msg(b, { t: 'atk', k: 'special', o: [0, 0, 0], d: [0, 0, -1] });
  assert.equal(boar.mood, 'attack');
  assert.equal(boar.target, a);
  assert.ok(ANIMAL_IDS.includes(boar.species));
  h.step(6);
  assert.ok(a.hp < 100);
  assert.equal(b.hp, b.maxHp);
});

/** A hunter bot alone with what the test puts around it. */
function botHunter() {
  const h = setup(2);
  h.live();
  const [bot, prey] = h.players[0].role === 'hunter' ? h.players : [...h.players].reverse();
  bot.bot = true;
  Object.defineProperty(h.room, 'online', { get: () => [prey] });
  return { h, bot, prey };
}

test('bots: a hunter lifts a flipped truck to its end instead of starting again and again', () => {
  const { h, bot, prey } = botHunter();
  h.put(prey, -55, -55);
  h.put(bot, 14.5, 42);
  h.g.truck.flipped = true;
  h.step(9);
  assert.equal(h.g.truck.flipped, false);
});

test('bots: a hunter whose way has ended walks on towards an enemy out of range', () => {
  const { h, bot, prey } = botHunter();
  bot.guns = bot.slots = ['smg']; bot.ammo.smg = 200;
  h.put(prey, -40, 40); prey.hp = prey.maxHp = 1e5;
  h.put(bot, 0, 40, 0, Math.PI / 2);
  h.g.truck.seats.fill(null); h.g.truck.pos = [55, 0, 55];
  h.step(1);
  bot.way = []; bot.wayTo = null; // reached its last point
  h.step(4);
  assert.ok(Math.hypot(bot.pos[0] + 40, bot.pos[2] - 40) < 32, `${bot.pos}`);
});

test('bots: nobody stands around for long because of a thing that cannot be reached', () => {
  const { h, bot, prey } = botHunter();
  h.put(prey, -55, -55);
  h.put(bot, 0, 30);
  const id = spawnCarcass(h.g, { ...prey, pos: [4, 0, 32], species: 'rabbit', wild: true, maxHp: 60 })?.id ?? [...h.g.carcasses.keys()][0];
  h.g.message = new Proxy(h.g.message, { apply: (fn, self, [p, m]) => (m.a === 'pickup' ? undefined : fn.call(self, p, m)) }); // out of reach
  let at = [...bot.pos], since = h.clock.ms, longest = 0;
  for (let i = 0; i < 25 * 10; i++) {
    h.step(0.1);
    if (Math.hypot(bot.pos[0] - at[0], bot.pos[2] - at[2]) > 3) { at = [...bot.pos]; since = h.clock.ms; }
    longest = Math.max(longest, h.clock.ms - since);
  }
  assert.ok(h.g.carcasses.has(id) && longest < 11000, `${longest} ms`);
});
