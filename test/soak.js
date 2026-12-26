// Hours of play in minutes: a room on a simulated clock with server bots and simulated people who do everything at random, also nonsense, lose their
// connection, leave and come back, while the host changes modes and maps. The state of the game is checked all the time.
// node --expose-gc test/soak.js [minutes=20] [seed=1] [people=4] [bots=4]
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openPacks } from '../server/pack.js';
import { Room } from '../server/room.js';
import { ANIMAL_IDS, ANIMAL_WEAPON_IDS, F, MAPS, MODES, UPGRADES, WEAPON_IDS } from '../shared/defs.js';
import { buildMap } from '../shared/maps/index.js';
import { rng } from '../shared/rng.js';
import { createWorld } from '../shared/world.js';
import { FakeSocket } from './fixtures.js';

const TICK = 1000 / 30;
const packs = openPacks(fileURLToPath(new URL('../dist/maps', import.meta.url)));
const worlds = new Map();
const getWorld = (id) => { if (!worlds.has(id)) worlds.set(id, createWorld(packs.load(id) ?? buildMap(id))); return worlds.get(id); };

/** Keeps only the newest state, unlike the socket of the other tests. */
class Client extends FakeSocket {
  constructor(name) { super(); Object.assign(this, { name, R: null, id: null, token: null, spawn: null, count: 0, walk: [0, 0], turnAt: 0 }); }
  send(s, opt = {}) {
    if (this.readyState !== 1) throw new Error('sent to a closed socket');
    super.send(s, opt);
    this.raw.length = 0;
    for (const m of this.msgs) {
      this.count++;
      if (m.t === 'R' || m.t === 'r' || m.players && m.truck) this.R = m; else if (m.t === 'C') this.C = m.list; else if (m.t === 'W') this.W = m.list; else if (m.t === 'S') this.S = m; else if (m.t === 'welcome') { this.id = m.id; this.token = m.token; } else if (m.t === 'ev') for (const e of m.l) if (e.t === 'spawn' && e.id === this.id) this.spawn = e.p;
    }
    this.msgs.length = 0;
  }
}

/** Throws at the first thing that must never happen. */
export function check(room, now) {
  const g = room.game, bad = (m) => { throw new Error(m); };
  if (!g) return;
  const num = (o, name) => { for (const v of o) if (!Number.isFinite(v)) bad(`${name}: ${o}`); };
  const { seats } = g.truck, m = g.match;
  num([...g.truck.pos, ...g.truck.vel, g.truck.yaw, g.truck.pitch, g.truck.roll, g.truck.hp], 'truck');
  if (Math.abs(g.truck.pos[1]) > 300) bad(`truck at height ${g.truck.pos[1]}`);
  seats.forEach((id, i) => { if (id !== null && g.players.get(id)?.seat !== i) bad(`seat ${i} belongs to ${id}, who sits on ${g.players.get(id)?.seat}`); });
  if (new Set(seats.filter((s) => s !== null)).size !== seats.filter((s) => s !== null).length) bad(`seats ${seats}`);
  for (const p of g.players.values()) {
    num([...p.pos, ...p.vel, p.yaw, p.pitch, p.hp, p.maxHp, p.money, p.pts, p.lives, p.fuel], `player ${p.id}`);
    if (p.hp > p.maxHp + 0.01 || p.hp < 0) bad(`hp ${p.hp}/${p.maxHp} of ${p.role} ${p.species}`);
    if (p.money < 0 || p.lives < 0) bad(`money ${p.money}, lives ${p.lives}`);
    if (p.seat !== null && (seats[p.seat] !== p.id || p.role !== 'hunter' || p.st !== 'alive' || !p.online)) bad(`player ${p.id} (${p.role}, ${p.st}, online ${p.online}) on seat ${p.seat}, seats ${seats}`);
    if (p.carry !== null && (g.carcasses.get(p.carry)?.by !== p.id || !p.online || p.st !== 'alive')) bad(`player ${p.id} (${p.st}, online ${p.online}) carries ${p.carry}`);
    if (p.st === 'down' && (p.downUntil === null || !p.downedBy)) bad('down without a time');
    if (p.hold && p.st !== 'alive') bad('a hold of somebody who is out');
    if (p.st === 'dead' && p.role === 'animal' && p.lives > 0 && m.phase === 'live' && !(p.respawnAt < now + 60000 && p.respawnAt !== null)) bad(`an animal that never comes back: ${p.respawnAt}`);
    if (p.guns.some((w) => !(p.ammo[w] >= 0))) bad(`ammo ${JSON.stringify(p.ammo)} for ${p.guns}`);
  }
  for (const w of g.wildlife.values()) num([...w.pos, ...w.vel, w.yaw, w.hp], `wild ${w.species}`);
  for (const c of g.carcasses.values()) {
    num([...c.pos, ...c.vel], 'carcass');
    if (c.where === 'carried' && g.actor(c.by)?.carry !== c.id) bad(`carcass ${c.id} carried by ${c.by}, who carries ${g.actor(c.by)?.carry}`);
  }
  if (!Number.isFinite(m.endsAt)) bad(`endsAt ${m.endsAt}`);
  if (room.online.length && now - m.endsAt > 1000) bad(`${g.mode.id}: phase ${m.phase} is over for ${now - m.endsAt} ms`);
  num([m.score.A, m.score.B], 'score');
  for (const [k, n] of [['wildlife', 60], ['projectiles', 200], ['carcasses', 60]]) if (g[k].size > n) bad(`${g[k].size} ${k}`);
}

const JUNK = [undefined, null, 0, -1, 1e308, NaN, 'x', '__proto__', 'constructor', [], {}, [1, 2], [1e9, -1e9, 1e9], ['a', 'b', 'c'], true, { length: 3 }, [[0, 0, -1]], 'truck', 'g5', 99999];
const KINDS = ['s', 'tr', 'nitro', 'shoot', 'detonate', 'reload', 'wind', 'swing', 'saw', 'block', 'toss', 'atk', 'atkhit', 'act', 'hold', 'species', 'buy', 'sell', 'chat', 'quack', 'team', 'ping', 'settings', 'bot', 'hello', 'zzz', 'start'];
const FIELDS = ['p', 'v', 'y', 'x', 'f', 'w', 'r', 'st', 'b', 'o', 'd', 'hits', 'k', 'id', 'on', 'a', 'seat', 'to', 's', 'kind', 'slot', 'arm', 'm', 'team', 'c', 'settings', 'map', 'mode', 'add'];

/** One person for one tick. */
function act(room, p, c, random, now) {
  const g = room.game, pick = (l) => l[Math.floor(random() * l.length)], say = (m) => room.message(p, JSON.parse(JSON.stringify(m)));
  if (random() < 0.02) { const m = { t: pick(KINDS) }; for (let i = 0; i < 4; i++) m[pick(FIELDS)] = pick(JUNK); try { say(m); } catch (e) { if (!/convert object to primitive/.test(e.message)) throw e; } }
  if (!g) return;
  const at = p.pos, near = (list) => { let best = null, d = Infinity; for (const a of list) { if (a === p) continue; const l = Math.hypot(a.pos[0] - at[0], a.pos[2] - at[2]); if (l < d) { d = l; best = a; } } return best; };
  if (now > c.turnAt) { c.turnAt = now + 500 + random() * 3000; const a = random() * Math.PI * 2, foe = random() < 0.6 && near([...g.players.values(), ...g.wildlife.values(), ...g.carcasses.values(), g.truck]); c.yaw = foe ? Math.atan2(at[0] - foe.pos[0], at[2] - foe.pos[2]) : a; c.speed = random() < 0.2 ? 0 : 7; }
  const pos = [at[0] - Math.sin(c.yaw) * c.speed / 30, 0, at[2] - Math.cos(c.yaw) * c.speed / 30], lim = g.map.half - 1;
  pos[0] = Math.max(-lim, Math.min(lim, pos[0])); pos[2] = Math.max(-lim, Math.min(lim, pos[2]));
  pos[1] = g.world.groundAt(pos[0], pos[2], at[1] + 0.7);
  if (random() < 0.05) pos[1] += 3;
  say({ t: 's', p: pos, v: [-Math.sin(c.yaw) * c.speed, 0, -Math.cos(c.yaw) * c.speed], y: c.yaw, x: random() - 0.5, f: random() < 0.9 ? F.GROUND : 0, w: Math.floor(random() * 8) });
  if (g.truck.owner === p.id) { const t = g.truck, v = 12, x = t.pos[0] - Math.sin(c.yaw) * v / 30, z = t.pos[2] - Math.cos(c.yaw) * v / 30; say({ t: 'tr', p: [x, g.world.groundAt(x, z, t.pos[1] + 1), z], v: [-Math.sin(c.yaw) * v, 0, -Math.cos(c.yaw) * v], y: c.yaw, x: 0, r: 0, st: 0, b: random() < 0.02 ? 12 : 0 }); }
  if (random() > 0.35) return;
  const d = [-Math.sin(c.yaw), (random() - 0.5) * 0.3, -Math.cos(c.yaw)], target = near([...g.players.values(), ...g.wildlife.values()]), body = near(g.carcasses.values()), o = [at[0], at[1] + 1.5, at[2]];
  pick([
    () => say({ t: 'shoot', w: pick(p.role === 'hunter' ? p.guns.concat('mounted') : p.arms), o, d: [d], hits: target ? [{ id: pick([target.id, 'truck', `g${Math.floor(random() * 120)}`]), part: pick(['head', 'body']), n: 1 }] : [] }),
    () => say({ t: 'atk', k: pick(['primary', 'ability', 'special', 'kick']), o, d }),
    () => say({ t: 'atkhit', k: pick(['pounce', 'charge', 'dive']), id: pick([target?.id ?? 1, 'truck']) }),
    () => { const w = pick(p.arms); say({ t: 'wind', w, c: 0 }); say({ t: 'swing', w, o, d, c: pick([0, 1, 2]) }); },
    () => say({ t: 'saw', on: random() < 0.7 }), () => say({ t: 'block', on: random() < 0.7 }), () => say({ t: 'toss', o, d }), () => say({ t: 'detonate' }), () => say({ t: 'nitro' }), () => say({ t: 'quack' }),
    () => say({ t: 'act', a: 'pickup', id: body?.id }), () => say({ t: 'act', a: 'steal', id: body?.id }), () => { if (random() < 0.1) say({ t: 'act', a: pick(['drop', 'throw']), d }); },
    () => say({ t: 'act', a: 'enter', seat: Math.floor(random() * 4) }), () => { if (random() < 0.05) say({ t: 'act', a: 'exit' }); },
    () => say({ t: 'act', a: 'use', id: Math.floor(random() * 120) }), () => say({ t: 'act', a: 'burrow', to: Math.floor(random() * 16) }),
    () => { const low = [...g.players.values()].find((q) => q.st === 'down'); say({ t: 'hold', k: pick(['revive', 'right', 'unstick']), id: low?.id, on: random() < 0.95 }); },
    () => say({ t: 'species', s: pick([...ANIMAL_IDS, 'hunter']) }),
    () => say({ t: 'buy', kind: 'weapon', id: pick(WEAPON_IDS), slot: pick([undefined, 0, 1, 5]) }), () => say({ t: 'buy', kind: 'arm', id: pick(ANIMAL_WEAPON_IDS), slot: pick([undefined, 0, 1]) }),
    () => say({ t: 'buy', kind: 'upgrade', id: pick(Object.keys(UPGRADES)) }), () => say({ t: 'buy', kind: 'ammo' }), () => { if (random() < 0.1) say({ t: 'sell', slot: Math.floor(random() * 6), arm: random() < 0.5 }); },
  ])();
}

/** The maps are big and random people rarely meet: puts some of them next to something, and gives them money. */
function bringTogether(g, random) {
  const pick = (l) => l[Math.floor(random() * l.length)], who = [...g.players.values()].filter((p) => p.st === 'alive' && p.online && p.seat === null && !p.travel);
  for (const p of who) p.money += 300;
  const p = pick(who), to = pick([...who, ...[...g.players.values()].filter((q) => q.st === 'down'), ...g.wildlife.values(), ...g.carcasses.values(), g.truck, g.truck, { pos: [g.map.shop.x, 0, g.map.shop.z] }]);
  if (!p || p === to) return;
  const lim = g.map.half - 2, x = Math.max(-lim, Math.min(lim, to.pos[0] + 2)), z = Math.max(-lim, Math.min(lim, to.pos[2] + 1));
  g.place(p, [x, g.world.groundAt(x, z, to.pos[1] + 1.5), z], p.yaw);
  p.placedUntil = 0;
  if (random() < 0.05) g.truck.hp = Math.min(g.truck.hp, 5);
  g.dirtyR = true;
}
/** Do the clients know what the server knows? */
function compare(room, clients) {
  const g = room.game;
  if (!g) return;
  const list = (l) => l.map((x) => `${x.id}/${x.where}/${x.by ?? x.slot ?? ''}`).sort().join(' '), here = [...g.players.values()].filter((p) => p.online && (p.st === 'alive' || p.st === 'down')).map((p) => p.id).sort().join();
  for (const c of clients) {
    if (c.readyState !== 1 || !c.C) continue;
    if (!g.dirtyC && list(c.C) !== list([...g.carcasses.values()].map((x) => ({ ...x, by: x.where === 'carried' ? x.by : null })))) throw new Error(`${c.name}: carcasses ${list(c.C)}`);
    if (!g.dirtyW && c.W.map((w) => w.id).join() !== [...g.wildlife.keys()].join()) throw new Error(`${c.name}: wildlife ${c.W.map((w) => w.id)}`);
    if (c.S && !c.bufferedAmount && c.S.ts === Math.round(g.now)) {
      if (c.S.a.filter((r) => r[0] < 100).map((r) => r[0]).sort().join() !== here) throw new Error(`${c.name} sees ${c.S.a.map((r) => r[0])} instead of ${here}`);
      for (const [id, x, y, z] of c.S.a) { const a = g.actor(id); if (id < 100 && Math.hypot(a.pos[0] - x, a.pos[1] - y, a.pos[2] - z) > 0.05) throw new Error(`${c.name}: ${id} is somewhere else`); }
    }
  }
  if (g.dirtyR || g.dirtyMoney) return;
  const plain = (R) => JSON.stringify({ ...R, t: 0, scores: 0, objective: 0, boss: 0, wave: 0, label: 0, players: R.players.map((p) => ({ ...p, ping: 0, bounty: 0, hp: 0, money: 0 })) }, (k, v) => (v === null ? undefined : v));
  const want = plain(JSON.parse(JSON.stringify(g.stateR())));
  for (const c of clients) {
    if (c.readyState !== 1 || !c.R || plain(c.R) === want) continue;
    const a = JSON.parse(plain(c.R)), z = JSON.parse(want), out = [];
    const walk = (x, y, at) => { if (typeof x === 'object' && x && typeof y === 'object' && y) for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], `${at}.${k}`); else if (x !== y) out.push(`${at}: ${x} instead of ${y}`); };
    walk(a, z, 'R');
    throw new Error(`${c.name} (${c.id}) has another state: ${out.slice(0, 6).join(', ')}`);
  }
}

/** Returns {matches, finished, ticks, errors, heap}. */
export function soak({ minutes = 20, seed = 1, people = 4, bots = 4, matchLimit = 6, report = () => {} } = {}) {
  const random = rng(seed), clock = { ms: 5000 }, errors = [];
  const room = new Room({ code: 'SOAKX', now: () => clock.ms, getWorld, random, log: (...a) => { errors.push(a); } });
  const clients = Array.from({ length: people }, (_, i) => new Client(`P${i + 1}`)), away = new Map();
  const enter = (i) => { const old = clients[i], c = clients[i] = new Client(old.name), { player, error } = room.join(c, c.name, random() < 0.8 ? old.token : null); if (error) { c.readyState = 3; away.set(i, clock.ms + 5000); return; } c.player = player; c.yaw = 0; c.speed = 0; };
  clients.forEach((_, i) => enter(i));
  const host = () => room.players.get(room.host), stats = { matches: 0, finished: 0, ticks: 0, errors, heap: [], modes: {} };
  let startedAt = 0, over = 0, lastCheck = 0, lastHeap = 0, combo = Math.floor(random() * 15);
  const end = clock.ms + minutes * 60000;
  while (clock.ms < end) {
    clock.ms += random() < 0.001 ? 400 : TICK;
    stats.ticks++;
    clients.forEach((c, i) => {
      if (away.has(i)) { if (clock.ms >= away.get(i)) { away.delete(i); enter(i); } return; }
      if (random() < 1 / 30 / 40) { // drops out for a moment, for long, or leaves
        const { player } = c;
        c.readyState = 3;
        room.disconnect(player, c, random() < 0.2);
        away.set(i, clock.ms + [100, 3000, 20000, 90000][Math.floor(random() * 4)]);
        return;
      }
      if (c.player.sock !== c) throw new Error('two sockets for one player');
      if (random() < 0.001) c.bufferedAmount = c.bufferedAmount ? 0 : 20000; // a slow line: no snapshots for a while
      if (random() < 0.0005) c.sleepUntil = clock.ms + random() * 60000;
      if (!(clock.ms < c.sleepUntil)) act(room, c.player, c, random, clock.ms);
    });
    if (!room.game && host()?.online) {
      if (startedAt) { startedAt = 0; over = clock.ms; }
      if (clock.ms - over > 1500) {
        const maps = Object.keys(MAPS), modes = Object.keys(MODES);
        combo++;
        const mode = modes[combo % modes.length], map = maps[combo % maps.length];
        room.message(host(), { t: 'settings', map, mode, roundTime: 60, roundsPerHalf: 2, ffaTime: 180, events: combo % 2 ? 'all' : 'some' });
        for (let i = room.players.size; i < people + bots; i++) room.message(host(), { t: 'bot', team: i % 2 ? 'A' : 'B', add: true });
        room.message(host(), { t: 'start' });
        if (!room.game) throw new Error(`the match did not start: ${JSON.stringify(errors)}`);
        startedAt = clock.ms; stats.matches++; stats.modes[`${mode}/${map}`] = (stats.modes[`${mode}/${map}`] ?? 0) + 1;
      }
    }
    if (room.game && clock.ms - startedAt > matchLimit * 60000 && host()?.online) room.message(host(), { t: 'end' });
    const before = room.game;
    if (!room.step()) throw new Error('the room is gone');
    if (before && !room.game) stats.finished++;
    if (clock.ms - lastCheck > 200) { lastCheck = clock.ms; check(room, clock.ms); compare(room, clients); if (room.game && random() < 0.1) bringTogether(room.game, random); }
    if (errors.length) { const e = errors[0].find((x) => x instanceof Error); throw e ?? new Error(JSON.stringify(errors[0])); }
    if (clock.ms - lastHeap > 60000) { lastHeap = clock.ms; globalThis.gc?.(); stats.heap.push(Math.round(process.memoryUsage().heapUsed / 1e5) / 10); report(`${Math.round((clock.ms - 5000) / 60000)} min, ${stats.matches} matches, heap ${stats.heap.at(-1)} MB, ${room.game?.mode.id} ${room.game?.map.id} ${room.game?.match.phase} ${room.game?.match.round}`); }
  }
  return stats;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && !process.env.NODE_TEST_CONTEXT) {
  const [minutes = 20, seed = 1, people = 4, bots = 4] = process.argv.slice(2).map(Number), t = performance.now();
  const s = soak({ minutes, seed, people, bots, report: process.env.QUIET ? undefined : console.log });
  console.log(JSON.stringify({ ...s, seconds: Math.round((performance.now() - t) / 1000) }));
}
