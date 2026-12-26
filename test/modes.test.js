// Free-for-all and co-op: rules, whole matches, people coming and going, the way back to the lobby and to another mode.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BRUMLA, COOP_MODE, FFA_MODE, MODES } from '../shared/defs.js';
import { damage } from '../server/combat.js';
import { addWild } from '../server/ai.js';
import { FakeSocket, setup } from './fixtures.js';

const phase = (h, seconds, want) => { for (let i = 0; i < seconds * 2 && h.g && h.g.match.phase !== want; i++) h.step(0.5); assert.equal(h.g?.match.phase, want); };
const R = (p) => p.sock.last('R');
const bots = (h, n) => { for (let i = 0; i < n; i++) h.msg(h.players[0], { t: 'bot', team: i % 2 ? 'A' : 'B', add: true }); };
const unshield = (h) => { for (const p of h.room.players.values()) p.spawnedAt = -1e9; };

// --- free-for-all ---

function ffa(n = 4, settings = {}) {
  const h = setup(n, { mode: 'ffa', ...settings });
  h.start();
  h.fight = () => { phase(h, FFA_MODE.prepTime + 1, 'live'); h.clearWild(); h.g.bossAt = Infinity; unshield(h); };
  return h;
}

test('ffa: the state says who is what, and nobody shares a team', () => {
  const h = ffa(4), [a, b] = h.players, r = R(a);
  assert.deepEqual([r.mode, r.phase, r.wave, r.objective], ['ffa', 'prep', null, null]);
  assert.deepEqual([a.role, b.role], ['hunter', 'animal']);
  assert.equal(new Set(r.players.map((p) => p.team)).size, 4);
  assert.equal(r.scores.length, 4);
  assert.equal(r.players[0].next, 'hunter');
});

test('ffa: a choice in prep works at once, during the fight after the next death', () => {
  const h = ffa(2), [a, b] = h.players;
  h.kill(b, a);
  assert.equal(b.st, 'alive', 'nobody gets hurt in prep');
  h.msg(b, { t: 'species', s: 'hunter' });
  h.msg(a, { t: 'species', s: 'bear' });
  assert.deepEqual([a.role, a.species, a.maxHp, b.role, b.maxHp], ['animal', 'bear', 340, 'hunter', 100]);
  h.msg(b, { t: 'species', s: 'dragon' });
  assert.equal(b.role, 'hunter');
  h.fight();
  h.msg(b, { t: 'species', s: 'wolf' });
  assert.equal(b.role, 'hunter');
  h.kill(b, a);
  h.step(FFA_MODE.respawnTime + 0.2);
  assert.deepEqual([b.role, b.species, b.st], ['animal', 'wolf', 'alive']);
});

test('ffa: points, money, bounty, gear over death, a shield after the respawn', () => {
  const h = ffa(4), [a, b, c, d] = h.players, { points: P } = FFA_MODE; // hunters a, c; animals b, d
  a.money = 5000;
  h.msg(a, { t: 'buy', kind: 'weapon', id: 'ak' });
  h.fight();
  const money = a.money;
  h.kill(b, a);
  assert.deepEqual([a.pts, a.kills, a.money - money, b.st, b.deaths], [P.animalKill, 1, FFA_MODE.killMoney, 'dead', 1]);
  assert.equal(h.g.carcasses.size, 1);
  h.step(0.2);
  assert.equal(R(a).leader, a.id);
  assert.equal(R(a).players[0].bounty, FFA_MODE.bounty);
  h.kill(a, d); // animal kills the leader
  assert.equal(d.pts, P.hunterKill + P.bounty);
  assert.equal(a.st, 'dead', 'no bleeding out');
  h.kill(b, d);
  h.kill(c, c);
  assert.equal(c.pts, 0);
  h.step(FFA_MODE.respawnTime + 0.1);
  assert.equal(a.st, 'alive');
  assert.ok(a.guns.includes('ak') && a.money === money + FFA_MODE.killMoney);
  assert.ok(Math.hypot(a.pos[0] - d.pos[0], a.pos[2] - d.pos[2]) > 15);
  h.kill(a, d);
  assert.equal(a.st, 'alive', 'shield');
  h.step(FFA_MODE.shield);
  h.kill(a, d);
  assert.equal(a.st, 'dead');
});

test('ffa: animals bite animals, hunters shoot hunters, the seller alone is paid', () => {
  const h = ffa(4), [a, b, c, d] = h.players;
  h.fight();
  h.put(b, 0, 0); h.put(d, 0, -1.5); h.put(a, 20, 0); h.put(c, 20, -5);
  h.msg(b, { t: 'atk', k: 'primary', o: b.pos, d: [0, 0, -1] });
  assert.ok(d.hp < d.maxHp);
  h.shoot(a, c);
  assert.ok(c.hp < c.maxHp);
  h.g.mode.onSale(h.g, { s: 'boar', wild: false }, a);
  assert.deepEqual([a.pts, a.sold, c.pts], [FFA_MODE.points.sale, 1, 0]);
  const wolf = addWild(h.g, 'wolf', [0, 0, 6]);
  h.put(b, 0, 7.5);
  h.msg(d, { t: 'species', s: 'duck' });
  damage(h.g, wolf, 10, { by: b });
  assert.ok(wolf.hp < wolf.maxHp);
});

test('ffa: the leader is shown every 20 seconds, the best one wins, then the lobby and a clean team match', () => {
  const h = ffa(3, { ffaTime: 60 }), [a, b, c] = h.players;
  h.fight();
  h.kill(b, a);
  h.step(FFA_MODE.spotEvery + 1);
  assert.equal(a.sock.events('spot').at(-1).id, a.id);
  phase(h, 60, 'matchEnd');
  h.step(0.2);
  const r = R(a);
  assert.equal(r.winner, a.id);
  assert.deepEqual(r.end.winners, [a.id]);
  h.step(FFA_MODE.matchEndTime + 2.6);
  assert.equal(h.g, null);
  h.msg(a, { t: 'settings', mode: 'teams' });
  h.start();
  h.step(0.2);
  const t = R(c);
  assert.deepEqual([t.mode, t.leader ?? null, t.scores ?? null, t.players[0].team, t.players[1].team, t.players[0].pts], ['teams', null, null, 'A', 'B', 0]);
  assert.deepEqual([a.role, b.role], ['hunter', 'animal']);
  assert.deepEqual(h.errors, []);
});

test('ffa: a draw, a leader who leaves, a newcomer, another host', () => {
  const h = ffa(3, { ffaTime: 90 }), [a, b, c] = h.players;
  h.fight();
  h.kill(b, a);
  h.room.disconnect(a, a.sock, true);
  assert.equal(h.room.host, b.id);
  h.step(61);
  assert.ok(!h.room.players.has(a.id));
  assert.equal(h.g.match.leader, null);
  const n = h.room.join(new FakeSocket(), 'Nový', null).player;
  assert.deepEqual([n.st, n.pts], ['alive', 0]);
  b.kills = c.kills = n.kills = b.deaths = c.deaths = n.deaths = b.pts = c.pts = n.pts = 0;
  h.clearWild();
  h.g.match.endsAt = h.g.now;
  h.step(0.2);
  assert.equal(h.g.match.phase, 'matchEnd');
  assert.equal(R(b).winner ?? null, null);
  assert.match(R(b).end.title, /Remíza/);
  assert.deepEqual(h.errors, []);
});

test('ffa: a whole match of bots', () => {
  const h = setup(1, { mode: 'ffa', ffaTime: 180 });
  bots(h, 7);
  h.start();
  phase(h, 230, 'matchEnd');
  const list = [...h.room.players.values()];
  assert.ok(list.reduce((n, p) => n + p.kills, 0) >= 10, `kills ${list.map((p) => p.kills)}`);
  assert.ok(list.every((p) => [...p.pos, p.hp, p.money].every(Number.isFinite)));
  assert.deepEqual(h.errors, []);
});

// --- co-op ---

function coop(n = 3) {
  const h = setup(n, { mode: 'coop' });
  h.start();
  /** Skips to the fight of wave w. */
  h.wave = (w) => { const m = h.g.match; if (m.round !== w || m.phase !== 'live') { h.g.wildlife.clear(); Object.assign(m, { round: w, phase: 'prep', endsAt: h.g.now }); h.step(0.05); } assert.equal(m.phase, 'live'); return COOP_MODE.waves[w - 1]; };
  /** Nothing comes and nobody bleeds: only the rules are looked at. */
  h.calm = () => { h.g.match.queue = []; h.g.match.nextAt = Infinity; };
  return h;
}
const sale = (h, p) => h.g.mode.onSale(h.g, { id: 9999, s: 'duck', wild: true }, p);

test('coop: everybody hunts, the shop is open and nobody is tied to it', () => {
  const h = coop(4), r = R(h.players[0]);
  assert.ok(h.players.every((p) => p.role === 'hunter' && p.st === 'alive'));
  assert.deepEqual([r.mode, r.phase, r.wave.n, r.wave.of], ['coop', 'prep', 1, COOP_MODE.waves.length]);
  assert.ok(r.players.every((p) => p.team === 'A'));
  assert.ok(!MODES.coop.leash);
  assert.equal(h.g.wildlife.size, 0);
  h.msg(h.players[0], { t: 'buy', kind: 'weapon', id: 'smg' });
  assert.ok(h.players[0].guns.includes('smg'));
});

test('coop: more hunters, more to do', () => {
  const small = coop(1), big = coop(8);
  for (const h of [small, big]) h.wave(3);
  assert.ok(big.g.match.need > small.g.match.need * 2);
  big.step(12);
  assert.ok(big.g.wildlife.size > 0 && big.g.wildlife.size <= COOP_MODE.maxAlive);
});

test('coop: carcasses finish wave 1, the pay is shared, the dead come back for the next one', () => {
  const h = coop(3), [a, b] = h.players;
  h.wave(1);
  h.calm();
  h.kill(b);
  assert.equal(b.st, 'down');
  h.step(16);
  assert.equal(b.st, 'dead');
  const { need } = h.g.match, money = a.money;
  for (let i = 0; i < need; i++) sale(h, a);
  h.step(0.1);
  const m = h.g.match;
  assert.deepEqual([m.phase, m.round, m.results[0]], ['prep', 2, true]);
  assert.ok(a.money >= money + COOP_MODE.waveMoney);
  assert.equal(b.st, 'alive');
  assert.equal(a.sold, need);
  h.step(0.2);
  assert.match(R(a).objective.text, /Další vlna/);
});

test('coop: a failed goal costs money and makes the next waves bigger', () => {
  const h = coop(4);
  h.wave(1);
  h.calm();
  h.g.match.endsAt = h.g.now + 100;
  h.step(0.2);
  assert.deepEqual([h.g.match.results[0], h.g.match.failed], [false, 1]);
  h.wave(3);
  const strict = h.g.match.need, easy = coop(4);
  easy.wave(3);
  assert.ok(strict > easy.g.match.need);
});

test('coop: cargo on the truck, eaten or saved', () => {
  const h = coop(2);
  const w = h.wave(2), { shop } = h.g.map;
  assert.equal([...h.g.carcasses.values()].filter((c) => c.where === 'bed').length, w.cargo);
  assert.ok(Math.hypot(h.g.truck.pos[0] - shop.x, h.g.truck.pos[2] - shop.z) > shop.r + 3);
  h.calm();
  h.step(0.2);
  assert.equal(h.g.match.phase, 'prep', 'no wolves left');
  assert.equal(h.g.match.results[0], true);
  h.wave(2);
  h.calm();
  addWild(h.g, 'wolf', [0, 0, -50]);
  for (const id of h.g.match.cargo.slice(0, w.cargo - w.keep + 1)) h.g.carcasses.delete(id);
  h.step(0.1);
  assert.equal(h.g.match.results.at(-1), false);
});

test('coop: animals take the shop apart unless somebody stops them', () => {
  const h = coop(2), { shop } = h.players.length && h.room.game.map;
  h.wave(4);
  h.calm();
  for (const p of h.players) h.put(p, -50, -50);
  for (let i = 0; i < 6; i++) addWild(h.g, 'boar', [shop.x + 6 + i, 0, shop.z], { orders: 'shop', arm: i ? null : 'axe' });
  h.step(6);
  assert.ok(h.g.match.shopHp < 100);
  phase(h, 60, 'prep');
  assert.equal(h.g.match.results[0], false);
  assert.equal(h.g.wildlife.size, 0);
});

test('coop: armed wildlife fights with what it holds', () => {
  const h = coop(2), [a, b] = h.players;
  h.wave(5);
  h.calm();
  h.put(a, -40, -40); h.put(b, 40, 50);
  const bear = addWild(h.g, 'bear', [-40, 0, -34], { orders: 'hunt', arm: 'chainsaw' });
  h.step(4);
  assert.ok(a.sock.events('saw').some((e) => e.id === bear.id && e.on));
  assert.ok(a.sock.events('dmg').some((e) => e.id === a.id && e.w === 'chainsaw'));
  assert.equal(a.sock.last('W').list.find((w) => w.id === bear.id).arm, 'chainsaw');
  h.g.wildlife.clear();
  Object.assign(b, { hp: 100, st: 'alive' });
  addWild(h.g, 'boar', [40, 0, 38], { orders: 'hunt', arm: 'nailgun' });
  h.step(6);
  assert.ok(a.sock.events('shot').some((e) => e.w === 'nailgun'));
});

test('coop: defeat when nobody stands, also when the last one leaves', () => {
  const h = coop(3), [a, b, c] = h.players;
  h.wave(1);
  h.calm();
  h.kill(a); h.kill(b);
  h.step(1);
  assert.equal(h.g.match.phase, 'live');
  h.room.disconnect(c, c.sock);
  h.step(2);
  assert.equal(h.g.match.phase, 'live', 'a short dropout does not lose the match');
  a.downUntil = b.downUntil = h.g.now + 60000;
  h.step(10);
  assert.equal(h.g.match.phase, 'matchEnd');
  h.step(0.2);
  assert.deepEqual([R(a).winner, R(a).end.won], ['wild', false]);
  h.step(COOP_MODE.matchEndTime + 2.6);
  assert.equal(h.g, null);
  assert.deepEqual(h.errors, []);
});

test('coop: a newcomer fights at once and gets some money, the host may go', () => {
  const h = coop(2), [a] = h.players;
  h.wave(3);
  h.calm();
  addWild(h.g, 'duck', [0, 0, -50]);
  const n = h.room.join(new FakeSocket(), 'Nový', null).player;
  assert.deepEqual([n.role, n.st, n.money], ['hunter', 'alive', COOP_MODE.startMoney + 2 * COOP_MODE.lateMoney]);
  h.room.disconnect(a, a.sock, true);
  assert.equal(h.room.host, h.players[1].id);
  h.step(62);
  assert.ok(!h.room.players.has(a.id));
  assert.deepEqual(h.errors, []);
});

test('coop: Brumla goes through his phases, is weak when dazed, and his death wins the match', () => {
  const h = coop(2), [a, b] = h.players;
  h.wave(6);
  const boss = h.g.wildlife.get(h.g.match.bossId);
  assert.equal(boss.maxHp, BRUMLA.hp[0] + 2 * BRUMLA.hp[1]);
  const keep = () => { for (const p of [a, b]) Object.assign(p, { hp: p.maxHp, st: 'alive' }); };
  const hit = (part) => { const before = boss.hp; damage(h.g, boss, 100, { by: a, w: 'ak', part }); return before - boss.hp; };
  const body = hit('body'), head = hit('head');
  assert.ok(head > body);
  boss.stunUntil = h.g.now + 1000;
  assert.equal(hit('body'), body * BRUMLA.dazed);
  boss.stunUntil = 0;
  const fight = (s) => { for (let i = 0; i < s * 4; i++) { keep(); h.step(0.25); h.put(a, boss.pos[0] + 14, boss.pos[2], boss.pos[1]); } };
  fight(12);
  assert.ok(a.sock.events('mood').some((e) => e.id === boss.id && e.k === 'charge'));
  boss.hp = boss.maxHp * 0.6;
  fight(15);
  assert.ok([...h.g.wildlife.values()].some((w) => w.species === 'wolf'), 'wolves');
  assert.ok(a.sock.events('proj').some((e) => e.by === boss.id && e.w === 'dynamite'), 'dynamite');
  boss.hp = boss.maxHp * 0.3;
  fight(3);
  assert.equal(R(a).boss.phase, 3);
  keep();
  h.kill(boss, b);
  h.step(0.2);
  assert.deepEqual([R(a).phase, R(a).winner, R(a).end.won, R(a).end.winners.length], ['matchEnd', 'hunters', true, 2]);
  assert.deepEqual(h.errors, []);
});

test('coop: a whole match of bots comes to an end, then a free-for-all starts clean', () => {
  const h = setup(1, { mode: 'coop' });
  bots(h, 7);
  h.start();
  h.msg(h.players[0], { t: 's', p: h.players[0].pos, v: [0, 0, 0], y: 0, x: 0, f: 1, w: 0 });
  phase(h, 1300, 'matchEnd');
  assert.ok(h.g.match.round >= 2 && h.g.match.kills > 10, `${h.g.match.round} ${h.g.match.kills}`);
  h.step(COOP_MODE.matchEndTime + 2.6);
  h.msg(h.players[0], { t: 'settings', mode: 'ffa' });
  h.start();
  h.step(0.2);
  const r = R(h.players[0]);
  assert.deepEqual([r.mode, r.wave, r.boss ?? null, r.end ?? null], ['ffa', null, null, null]);
  assert.ok(r.players.every((p) => p.pts === 0 && p.st === 'alive'));
  assert.deepEqual(h.errors, []);
});
