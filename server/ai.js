// Wildlife with a mind of its own. Thinking is staggered (about 2-3 times a second per animal), walking runs every tick.
// Every species has its own `think`, which sets `mood`, `speed` and either `heading` or a way around obstacles (server/nav.js).
// Rabbits warn each other, dig in and steal ammunition; ducks fly as a flock and bomb whoever annoys them; wolves hunt as a pack
// and rob the truck; boars guard their place and charge; the bear follows noise and carcasses. Data in WILD and BOSS.
import { ANIMALS, ANIMAL_GRIP, ANIMAL_IDS, ANIMAL_WEAPONS, BOSS, F, WEAPONS, WEAPON_IDS, WILD } from '../shared/defs.js';
import { r2 } from './protocol.js';
import { centre, dist, dist2d, eyeOf, isAlive, isBurrowed, isCrouched, isHunter, isPrey, specOf } from './actors.js';
import { rayActor } from '../shared/world.js';
import { damage, push } from './combat.js';
import { isRooted, slow } from './effects.js';
import { nextPoint, routeTo, stopWay, unwedge } from './nav.js';
import { launchPoop } from './projectiles.js';
import { devour, dropCarried, ejectFromBed, pickup, steal } from './carcasses.js';
import { closestOnTruck, damageTruck, ramGuard } from './truck.js';
import { WILD_GONE, hiddenSpot, wildSpot } from './zones.js';
import { trampleGadgets } from './gadgets.js';

const SHY = new Set(['duck', 'rabbit']);
const AGGRO = { wolf: 8, boar: 0, bear: 14 }; // attacks a hunter it sees this close; a boar warns first
const GIVE_UP = 42;
const ANGER_TIME = 14000;
const SLIM = { ...BOSS, radius: 0.7 };
const SAY_AGAIN = 3500;                        // ms before the same mood is announced again
const NOISE_TIME = 12000;                      // ms for which a shot draws the bear and the wolves
const TAU = Math.PI * 2;
const AIRBORNE = new Set(['flee', 'fly', 'bomb']);
const live = (g) => g.match.phase === 'live';
const yawTo = (a, b) => Math.atan2(a[0] - b[0], a[2] - b[2]); // yaw that looks from a to b
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// --- population ---

export function populate(g) {
  g.wildlife.clear();
  g.wildQueue = [];
  g.pack = { phase: 'roam', until: 0, target: null };
  g.flock = { goal: null, at: 0 };
  g.noise = g.blood = null;
  g.thiefAt = g.now + 30000;
  g.bossAt = g.mode.rules.boss !== false && g.random() < BOSS.chance ? g.now + (g.mode.rules.prepTime + g.settings.roundTime * (0.15 + g.random() * 0.35)) * 1000 : Infinity;
  for (let i = 0; i < g.mode.rules.wildlife; i++) spawnWild(g, i === 0 && g.match.event?.id === 'goldduck');
}

/** The species that is missing most, with a little chance of something else. */
function nextSpecies(g) {
  const count = {};
  for (const w of g.wildlife.values()) if (!w.boss) count[w.species] = (count[w.species] ?? 0) + 1;
  if (g.random() < 0.15) return ['rabbit', 'wolf', 'boar'][Math.floor(g.random() * 3)];
  let best = 'duck', gap = -Infinity;
  for (const [s, n] of WILD.mix) { const d = n - (count[s] ?? 0) + g.random() * 0.5; if (d > gap) { gap = d; best = s; } }
  return best;
}

function spawnWild(g, gold = false, boss = false) {
  const species = boss ? 'bear' : gold ? 'duck' : nextSpecies(g), spots = g.map.spawns.wildlife;
  // Ducks and wolves join their own kind.
  const mate = !boss && (species === 'duck' || species === 'wolf') ? [...g.wildlife.values()].find((w) => w.species === species && !w.gold) : null;
  if (g.zone && live(g)) { const s = wildSpot(g, mate); return addWild(g, species, [s.x, 0, s.z], { gold, boss }); }
  let best = spots[0], score = -Infinity;
  for (let i = 0; i < 6; i++) { // random spot, preferring one away from hunters
    const s = spots[Math.floor(g.random() * spots.length)];
    let d = 60;
    for (const p of g.players.values()) if (isPrey(g, p) && isAlive(p)) d = Math.min(d, Math.hypot(p.pos[0] - s.x, p.pos[2] - s.z));
    if (mate) d -= Math.hypot(mate.pos[0] - s.x, mate.pos[2] - s.z) * 0.5;
    if (d > score) { score = d; best = s; }
  }
  return addWild(g, species, [best.x, 0, best.z], { gold, boss });
}

/** Puts an animal on the map. more: gold, boss, hp, arm (a weapon in its paws), orders (see `ordered`), brain (its own think). */
export function addWild(g, species, [x, , z], more = {}) {
  const spec = more.boss ? BOSS : ANIMALS[species], hp = more.hp ?? spec.hp;
  const w = {
    id: g.nextWild++, wild: true, gold: false, boss: false, role: 'animal', online: true, st: 'alive', species, maxHp: hp,
    pos: [x, g.world.groundAt(x, z, g.map.heightAt(x, z) + 1.8), z], vel: [0, 0, 0], yaw: g.random() * TAU, flags: F.GROUND,
    mood: 'idle', heading: 0, speed: 0, thinkAt: g.now + g.random() * 500, moodUntil: 0, target: null, way: null, wayTo: null,
    biteAt: 0, stunUntil: 0, hurtAt: -1e9, stuck: 0, grounded: true, carry: null, seat: null, special: null,
    said: null, saidAt: 0, readyAt: 0, home: [x, 0, z], bombs: 0, hurtOnce: false, loot: null, floor: 0,
    arm: null, orders: null, brain: null, sawing: false, shotAt: 0, burst: 0, ...more, hp,
  };
  g.wildlife.set(w.id, w);
  g.dirtyW = true;
  return w;
}

/** Everybody goes home, without a carcass: the end of a wave. */
export function clearWildlife(g) {
  for (const w of g.wildlife.values()) if (w.carry !== null) dropCarried(g, w);
  g.wildlife.clear();
  g.wildQueue = [];
  g.dirtyW = true;
}

export function removeWild(g, w) {
  if (w.carry !== null) dropCarried(g, w);
  g.blood = { pos: [...w.pos], at: g.now };
  if (w.loot) giveBack(g, w);
  g.wildlife.delete(w.id);
  if (!w.boss && g.mode.rules.wildlife) g.wildQueue.push(g.now + WILD.respawn * 1000);
  g.dirtyW = true;
}

// --- helpers ---

/** Tells the clients what the animal is up to, so that they can show it. */
export function say(g, w, k) {
  if (w.said === k && g.now - w.saidAt < SAY_AGAIN) return;
  w.said = k; w.saidAt = g.now;
  g.emit({ t: 'mood', id: w.id, k });
}
export function setMood(w, mood, until = 0) { w.mood = mood; w.moodUntil = until; stopWay(w); }

/** [player or null, metres]. except = somebody who does not count. */
export function nearestHunter(g, pos, except = null) {
  let near = null, d = Infinity;
  for (const p of g.players.values()) {
    if (p === except || !isPrey(g, p) || !isAlive(p)) continue;
    const l = dist(p.pos, pos);
    if (l < d) { d = l; near = p; }
  }
  return [near, d];
}
export const sees = (g, w, a) => !g.world.blocked(eyeOf(w), centre(a));
/** 1 = looks straight at it, -1 = has it behind. */
const looksAt = (p, pos) => { const x = pos[0] - p.pos[0], z = pos[2] - p.pos[2]; return (-Math.sin(p.yaw) * x - Math.cos(p.yaw) * z) / (Math.hypot(x, z) || 1); };

export function walkTo(g, w, x, z, speed) {
  const lim = g.map.half - 3;
  w.speed = speed;
  routeTo(g, w, Math.max(-lim, Math.min(lim, x)), Math.max(-lim, Math.min(lim, z)));
}
/** A long way off from somebody, around obstacles. */
function runFrom(g, w, from, metres, speed) {
  const a = yawTo(from, w.pos) + (g.random() - 0.5) * 0.8;
  walkTo(g, w, w.pos[0] - Math.sin(a) * metres, w.pos[2] - Math.cos(a) * metres, speed);
}
function stroll(g, w, spec) {
  if (g.now <= w.moodUntil) return;
  w.moodUntil = g.now + 1500 + g.random() * 4000;
  stopWay(w);
  w.speed = g.random() < 0.45 ? 0 : spec.walk * 0.35;
  w.heading = w.yaw + (g.random() - 0.5) * 2.5;
}

function flee(g, w, from) {
  if (w.mood !== 'flee') say(g, w, 'flee');
  setMood(w, 'flee', g.now + 2500 + g.random() * 2000);
  w.zig = w.zig === 1 ? -1 : 1;
  w.from = [...from];
  w.heading = yawTo(w.pos, from) + Math.PI + (w.species === 'rabbit' ? w.zig * 0.6 : (g.random() - 0.5) * 0.9);
  w.speed = specOf(w).sprint * 0.8;
}

// --- what happens to them ---

export function provoke(g, w, by) {
  if (w.brain) { if (isPrey(g, by)) w.hurtAt = g.now; return; }
  if (!isPrey(g, by)) return;
  w.hurtAt = g.now;
  if (w.species === 'rabbit') { flee(g, w, by.pos); return; }
  if (w.species === 'duck') {
    // Those who are still in the air pay it back.
    for (const d of g.wildlife.values()) {
      if (d.species !== 'duck' || dist2d(d.pos, w.pos) > 40) continue;
      if (d === w || g.random() < 0.6) bombRun(g, d, by); else flee(g, d, by.pos);
    }
    return;
  }
  if (w.mood === 'retreat' || w.mood === 'charge') return;
  if (w.species === 'wolf') { strike(g, by); if (w.carry !== null) dropCarried(g, w); }
  setMood(w, 'attack', g.now + ANGER_TIME);
  w.target = by;
}

export function hearNoise(g, src, radius) {
  if (radius > 10) g.noise = { pos: [src.pos[0], src.pos[1], src.pos[2]], at: g.now };
  scare(g, src.pos, radius);
}
/** Ducks and rabbits run from pos. */
export function scare(g, pos, radius) {
  for (const w of g.wildlife.values()) {
    if (!SHY.has(w.species) || isBurrowed(w) || w.mood === 'bomb' || w.mood === 'flee' && w.moodUntil - g.now > 2000) continue;
    if (dist2d(w.pos, pos) < radius) flee(g, w, pos);
  }
}

/** The howl of a wolf player: the wildlife around goes for the hunters. */
export function rally(g, p) {
  if (!live(g)) return;
  for (const w of g.wildlife.values()) {
    if (w.species === 'rabbit' || dist2d(w.pos, p.pos) > WILD.howlRadius) continue;
    const [h, d] = nearestHunter(g, w.pos, p);
    if (!h || d > 70) continue;
    say(g, w, 'rage');
    if (w.species === 'duck') bombRun(g, w, h);
    else { setMood(w, 'attack', g.now + ANGER_TIME); w.target = h; w.readyAt = 0; }
  }
}

// --- rabbit ---

function thinkRabbit(g, w, near, d) {
  const cfg = WILD.rabbit, spec = specOf(w);
  if (w.special) {
    if (g.now < w.special.until) return;
    w.special = null; // jumps out somewhere else
    w.vel[1] = 5; w.grounded = false;
    if (near && d < WILD.sight) flee(g, w, near.pos); else setMood(w, 'idle');
    return;
  }
  if (w.mood === 'thief') {
    const t = w.target;
    if (!isAlive(t) || t.seat !== null || g.now > w.moodUntil || (dist(t.pos, w.pos) < 12 && looksAt(t, w.pos) > 0.75)) { flee(g, w, t.pos); return; }
    if (dist(t.pos, w.pos) < 2) { rob(g, w, t); return; }
    walkTo(g, w, t.pos[0] + Math.sin(t.yaw) * 1.2, t.pos[2] + Math.cos(t.yaw) * 1.2, dist(t.pos, w.pos) > 12 ? spec.walk : spec.walk * 0.75);
    return;
  }
  if (near && d < (isCrouched(near) ? WILD.sight / 2 : WILD.sight)) {
    if (w.mood !== 'flee' && w.mood !== 'alert') { // a stomp warns the others
      say(g, w, 'alert');
      for (const o of g.wildlife.values()) if (o !== w && o.species === 'rabbit' && o.mood === 'idle' && dist2d(o.pos, w.pos) < cfg.warn) { o.mood = 'alert'; o.moodUntil = g.now + 900; o.speed = 0; o.heading = yawTo(o.pos, near.pos); }
    }
    if (d < 9 && w.grounded && g.now > w.readyAt && live(g) && g.random() < 0.45) {
      w.readyAt = g.now + cfg.digEvery * 1000;
      flee(g, w, near.pos);
      w.special = { type: 'burrow', until: g.now + cfg.dig * 1000 };
      w.heading += (g.random() - 0.5) * 2.4;
      w.speed = spec.special.speed;
    } else flee(g, w, near.pos);
    return;
  }
  if (w.mood === 'alert' && near && g.now > w.moodUntil) { flee(g, w, near.pos); return; }
  if (w.mood === 'flee') {
    if (g.now > w.moodUntil) setMood(w, 'idle');
    else { w.zig = -w.zig; w.heading = yawTo(w.from, w.pos) + w.zig * 0.75; }
    return;
  }
  if (w.mood === 'idle' && live(g) && g.now > g.thiefAt && near && isHunter(near) && d < 45 && near.seat === null && near.ammo[WEAPON_IDS[near.w]] > 6) {
    g.thiefAt = g.now + (cfg.thiefEvery + g.random() * 20) * 1000;
    setMood(w, 'thief', g.now + 14000);
    w.target = near;
    return;
  }
  stroll(g, w, spec);
}
/** Runs off with part of the ammunition of the gun in hand; whoever shoots the rabbit gets it. */
function rob(g, w, t) {
  const id = WEAPON_IDS[t.w], n = Math.min(WEAPONS[id].mag, Math.ceil((t.ammo[id] ?? 0) * WILD.rabbit.loot));
  if (n > 0) {
    t.ammo[id] -= n;
    w.loot = { id, n };
    say(g, w, 'steal');
    g.emit({ t: 'ammo', id: t.id, left: { ...t.ammo } });
    g.emit({ t: 'msg', m: `Králík ukradl ${n} nábojů hráči ${t.name}! Ulovte ho, dokud je má.` });
  }
  flee(g, w, t.pos);
  w.moodUntil = g.now + 6000;
}
function giveBack(g, w) {
  const [h] = nearestHunter(g, w.pos), { id, n } = w.loot;
  if (!h || !isHunter(h) || !(h.ammo[id] >= 0)) return;
  h.ammo[id] += n;
  g.emit({ t: 'ammo', id: h.id, left: { ...h.ammo } });
  g.emit({ t: 'msg', m: `${h.name} má zpátky ${n} ukradených nábojů.` });
}

// --- ducks ---

function thinkDuck(g, w, near, d) {
  if (w.mood === 'bomb') { dropBombs(g, w); return; }
  if (near && d < (isCrouched(near) ? WILD.sight / 2 : WILD.sight) && w.mood !== 'flee' && !(w.mood === 'fly' && w.pos[1] - near.pos[1] > 5)) {
    say(g, w, 'alert');
    for (const o of g.wildlife.values()) if (o.species === 'duck' && o.mood !== 'bomb' && dist2d(o.pos, w.pos) < 20) flee(g, o, near.pos);
    return;
  }
  if (w.mood === 'flee') { if (g.now > w.moodUntil) { setMood(w, 'fly', g.now + 30000); g.flock.goal ??= landing(g, w); } return; }
  if (w.mood === 'fly') { inFlock(g, w); return; }
  if (w.mood === 'land') { w.speed = 1.5; if (w.grounded) { setMood(w, 'idle'); w.readyAt = g.now + 14000 + g.random() * 14000; } return; }
  if (g.now > w.readyAt && w.readyAt) { // all of them take off together
    g.flock.goal = landing(g, w);
    for (const o of g.wildlife.values()) if (o.species === 'duck' && o.mood === 'idle' && dist2d(o.pos, w.pos) < 30) { setMood(o, 'fly', g.now + 30000); o.readyAt = 0; }
    return;
  }
  w.readyAt ||= g.now + 6000 + g.random() * 14000;
  stroll(g, w, specOf(w));
}
/** Somewhere quiet: water when there is some, else a roof or a meadow. */
function landing(g, w) {
  const { spawns, waterLevel, heightAt, half } = g.map;
  const near = g.zone ? g.world.map.spawns.wildlife.filter((s) => Math.hypot(s.x - w.pos[0], s.z - w.pos[2]) < 90) : null, pool = near?.length ? near : spawns.wildlife;
  let best = null, score = -Infinity;
  for (let i = 0; i < 8; i++) {
    const s = pool[Math.floor(g.random() * pool.length)], lim = half - 8;
    const x = Math.max(-lim, Math.min(lim, s.x + (g.random() - 0.5) * 30)), z = Math.max(-lim, Math.min(lim, s.z + (g.random() - 0.5) * 30));
    const [, d] = nearestHunter(g, [x, 0, z]);
    const wet = waterLevel !== null && heightAt(x, z) < waterLevel, roof = g.world.groundAt(x, z) - heightAt(x, z) > 2.5;
    const v = Math.min(d, 60) + (wet ? 35 : roof ? 20 : 0) + Math.min(40, Math.hypot(x - w.pos[0], z - w.pos[2])) * 0.5;
    if (v > score) { score = v; best = [x, 0, z]; }
  }
  return best;
}
/** The first duck flies ahead, the others behind it in a V. */
function inFlock(g, w) {
  const flock = [];
  for (const o of g.wildlife.values()) if (o.species === 'duck' && o.mood === 'fly') flock.push(o);
  const lead = flock[0], k = flock.indexOf(w), cruise = specOf(w).fly.speed * 0.8;
  const goal = g.flock.goal ??= landing(g, w);
  if (w === lead) {
    const l = dist2d(w.pos, goal);
    w.heading = yawTo(w.pos, goal); w.speed = cruise;
    if (l < 7 || g.now > w.moodUntil) { for (const o of flock) setMood(o, 'land'); g.flock.goal = null; }
    return;
  }
  const row = Math.ceil(k / 2), side = k % 2 ? 1 : -1, fx = -Math.sin(lead.yaw), fz = -Math.cos(lead.yaw);
  const spot = [lead.pos[0] - fx * row * 2.4 - fz * side * row * 2 + fx * 6, 0, lead.pos[2] - fz * row * 2.4 + fx * side * row * 2 + fz * 6];
  w.heading = yawTo(w.pos, spot);
  w.speed = Math.min(cruise * 1.35, Math.max(cruise * 0.6, dist2d(w.pos, spot) / 6 * cruise));
}
function bombRun(g, w, by) {
  setMood(w, 'bomb', g.now + 11000);
  w.target = by; w.bombs = WILD.duck.bombs; w.speed = specOf(w).fly.speed * 0.8;
  w.readyAt = g.now + 900;
  say(g, w, 'rage');
}
function dropBombs(g, w) {
  const t = w.target, cfg = WILD.duck;
  w.thinkAt = g.now + 120;
  if (!isAlive(t) || !isPrey(g, t) || g.now > w.moodUntil || w.bombs <= 0) { flee(g, w, t.pos); return; }
  const at = t.seat !== null ? g.truck.pos : t.pos, l = dist2d(w.pos, at);
  // Flies over, on for a while and turns back.
  if (l > 9 || looksAt(w, at) > 0.3) w.heading = yawTo(w.pos, at);
  if (l > 3.2 || g.now < w.readyAt || !live(g)) return;
  w.readyAt = g.now + cfg.bombEvery * 1000;
  w.bombs--;
  g.emit({ t: 'atk', id: w.id, k: 'ability' });
  launchPoop(g, w, { dmg: cfg.bombDmg, radius: cfg.bombRadius });
}

// --- wolves ---

const wolves = (g) => { const l = []; for (const w of g.wildlife.values()) if (w.species === 'wolf' && w.mood !== 'retreat' && w.mood !== 'carry') l.push(w); return l; };

function strike(g, target) { Object.assign(g.pack, { phase: 'strike', target, from: g.now, until: g.now + ANGER_TIME }); }

/** What the pack does; decided by whichever wolf thinks first. */
function leadPack(g, pack) {
  const p = g.pack;
  if (p.phase !== 'roam' && (!isAlive(p.target) || !isHunter(p.target))) { p.phase = 'roam'; p.until = g.now + 3000; }
  if (g.now < p.until) return;
  if (p.phase === 'stalk') { strike(g, p.target); for (const w of pack) say(g, w, 'charge'); return; }
  if (p.phase === 'strike') { p.phase = 'roam'; p.until = g.now + 6000; return; }
  p.until = g.now + 1200;
  // Looks for a hunter who is alone, or goes after the last shot.
  const lead = pack[0], heard = g.noise && g.now - g.noise.at < NOISE_TIME;
  let best = null, score = 0;
  for (const h of g.players.values()) {
    if (!isPrey(g, h) || !isAlive(h) || h.seat !== null) continue;
    const d = dist2d(h.pos, lead.pos), loud = heard && dist2d(g.noise.pos, h.pos) < 8;
    if (d > (loud ? 75 : 45)) continue;
    let alone = 25;
    for (const m of g.players.values()) if (m !== h && isPrey(g, m) && isAlive(m)) alone = Math.min(alone, dist2d(m.pos, h.pos));
    const v = 60 - d * 0.6 + alone + (h.hp < 50 ? 20 : 0);
    if (v > score) { score = v; best = h; }
  }
  if (!best) return;
  Object.assign(p, { phase: 'stalk', target: best, from: g.now, until: g.now + 5000 + g.random() * 4500 });
  say(g, lead, 'howl');
}

function thinkWolf(g, w, near, d) {
  const cfg = WILD.wolf, spec = specOf(w), run = spec.sprint * 0.78;
  if (w.mood === 'carry') {
    if (w.carry === null) { setMood(w, 'idle'); return; }
    if (g.now > w.moodUntil) { devour(g, w); w.hp = Math.min(spec.hp, w.hp + 40); setMood(w, 'idle'); return; }
    if (near && d < 28) { if (!w.way?.length) runFrom(g, w, near.pos, 30, run * 0.85); } else { w.speed = 0; stopWay(w); }
    return;
  }
  if (w.mood === 'retreat') {
    if (g.now > w.moodUntil) { // calls the others together
      say(g, w, 'howl');
      if (isAlive(w.target)) strike(g, w.target);
      setMood(w, 'idle');
    } else if (near && !w.way?.length) runFrom(g, w, near.pos, 35, run);
    return;
  }
  if (!w.hurtOnce && w.hp < spec.hp * cfg.retreat) {
    w.hurtOnce = true;
    if (near) w.target = near;
    setMood(w, 'retreat', g.now + 6000);
    say(g, w, 'flee');
    runFrom(g, w, (near ?? w).pos, 35, run);
    return;
  }
  if (w.mood === 'raid') { raid(g, w, run); return; }
  if (live(g) && w.mood !== 'attack' && near && d < AGGRO.wolf && sees(g, w, near)) { setMood(w, 'attack', g.now + ANGER_TIME); w.target = near; say(g, w, 'rage'); }
  if (w.mood === 'attack') { chase(g, w, run); return; }

  const pack = wolves(g), i = pack.indexOf(w), p = g.pack;
  if (live(g)) {
    leadPack(g, pack);
    if (i === pack.length - 1 && p.phase !== 'strike' && wantsCargo(g, w)) { setMood(w, 'raid', g.now + 15000); raid(g, w, run); return; }
    if (p.phase === 'roam' && !near) return;
    const c = p.phase === 'roam' && looseCarcass(g, w);
    if (c) { walkTo(g, w, c.pos[0], c.pos[2], run * 0.8); if (dist(c.pos, w.pos) < 2.5) take(g, w, () => pickup(g, w, c.id)); return; }
  }
  if (!live(g) || p.phase === 'roam') { // the others stay near the first one
    if (i > 0 && dist2d(w.pos, pack[0].pos) > 9) walkTo(g, w, pack[0].pos[0] + 3 * i, pack[0].pos[2] + 2, spec.walk);
    else stroll(g, w, spec);
    return;
  }
  const t = p.target, l = dist2d(t.pos, w.pos);
  if (p.phase === 'strike') {
    // One keeps the hunter busy in front while the others come from behind.
    if (i === 0 && pack.length > 1 && g.now - p.from < 2600 && l > 5) { circle(g, w, t, 9, Math.sin(g.now / 700) * 0.7, run * 0.8); say(g, w, 'warn'); return; }
    setMood(w, 'attack', g.now + ANGER_TIME); w.target = t;
    chase(g, w, run);
    return;
  }
  // Out of sight, each on another side of the hunter.
  const side = Math.PI + (i - (pack.length - 1) / 2) * 1.3;
  circle(g, w, t, cfg.stalk, side, l > 30 ? run : spec.walk * 0.9, true);
}
/** Walks to a place around the target; angle 0 is in front of it. hidden = rather where it cannot see. */
function circle(g, w, t, r, angle, speed, hidden = false) {
  let best = null;
  for (let i = 0; i < (hidden ? 3 : 1); i++) {
    const a = t.yaw + angle + [0, 0.5, -0.5][i], x = t.pos[0] - Math.sin(a) * r, z = t.pos[2] - Math.cos(a) * r;
    best ??= [x, z];
    if (hidden && g.world.blocked(eyeOf(t), [x, g.map.heightAt(x, z) + 1, z])) { best = [x, z]; break; }
  }
  if (Math.hypot(best[0] - w.pos[0], best[1] - w.pos[2]) < 2.5) { w.speed = 0; stopWay(w); w.heading = yawTo(w.pos, t.pos); } else walkTo(g, w, best[0], best[1], speed);
}
function chase(g, w, run) {
  const t = w.target, spec = specOf(w);
  if (!isAlive(t) || !isPrey(g, t) || g.now > w.moodUntil || dist(t.pos, w.pos) > GIVE_UP * 1.4) { setMood(w, 'idle'); return; }
  w.thinkAt = g.now + 200;
  const l = dist2d(t.pos, w.pos), at = t.seat !== null ? closestOnTruck(g.truck, w.pos) : t.pos;
  if (l > spec.atk.range * 0.6) walkTo(g, w, at[0], at[2], run); else { w.speed = 0; stopWay(w); w.heading = yawTo(w.pos, t.pos); }
  const { pounce } = WILD.wolf;
  if (w.species !== 'wolf' || !live(g) || l < 3.5 || l > 8 || g.now < w.readyAt || !w.grounded || !sees(g, w, t)) return;
  w.readyAt = g.now + pounce.cooldown * 1000;
  w.yaw = w.heading = yawTo(w.pos, t.pos);
  w.vel = [-Math.sin(w.yaw) * pounce.forward, pounce.up, -Math.cos(w.yaw) * pounce.forward];
  w.leapUntil = g.now + 700; w.grounded = false;
  g.emit({ t: 'atk', id: w.id, k: 'ability' });
}
const inBed = (g) => { for (const c of g.carcasses.values()) if (c.where === 'bed') return c; return null; };
function wantsCargo(g, w) {
  if (!inBed(g) || g.truck.flipped || Math.hypot(g.truck.vel[0], g.truck.vel[2]) > 1 || dist2d(g.truck.pos, w.pos) > 80) return false;
  const [, d] = nearestHunter(g, g.truck.pos);
  return d > 9;
}
/** Lies alone, so nobody will miss it. */
function looseCarcass(g, w) {
  for (const c of g.carcasses.values()) if (c.where === 'ground' && dist2d(c.pos, w.pos) < 35 && nearestHunter(g, c.pos)[1] > 16) return c;
  return null;
}
function take(g, w, how) {
  how();
  if (w.carry === null) return;
  setMood(w, 'carry', g.now + WILD.wolf.eat * 1000);
  say(g, w, 'steal');
}
function raid(g, w, run) {
  const c = inBed(g);
  if (!c || g.now > w.moodUntil || g.truck.flipped) { setMood(w, 'idle'); return; }
  const at = closestOnTruck(g.truck, w.pos);
  if (dist(at, w.pos) < 2.8) take(g, w, () => steal(g, w, c.id)); else walkTo(g, w, at[0], at[2], run);
}

// --- boar ---

function thinkBoar(g, w, near, d) {
  const cfg = WILD.boar, spec = specOf(w);
  if (w.mood === 'charge') { if (g.now > w.moodUntil) calmDown(g, w, cfg.rest); return; }
  if (w.mood === 'attack') { // angry: closes in, then charges from a few metres
    const t = w.target;
    if (!isAlive(t) || !isPrey(g, t) || g.now > w.moodUntil || dist(t.pos, w.pos) > GIVE_UP) { setMood(w, 'idle'); return; }
    const l = dist2d(t.pos, w.pos);
    w.thinkAt = g.now + 200;
    if (g.now < w.readyAt && l < 7) { runFrom(g, w, t.pos, 9, spec.walk); return; } // takes a run-up
    if (g.now >= w.readyAt && l < 13 && live(g) && sees(g, w, t)) { warn(g, w, t, 700); return; }
    walkTo(g, w, t.pos[0], t.pos[2], l > 12 ? spec.sprint * 0.75 : spec.walk);
    return;
  }
  if (w.mood === 'warn') {
    const t = w.target;
    if (!isAlive(t) || dist2d(t.pos, w.pos) > cfg.guard + 7) { setMood(w, 'idle'); return; }
    w.heading = yawTo(w.pos, t.pos); w.speed = 0; w.thinkAt = g.now + 120;
    if (g.now > w.moodUntil) charge(g, w, t);
    return;
  }
  if (live(g) && near && d < cfg.guard && g.now > w.readyAt && sees(g, w, near)) { warn(g, w, near, cfg.warn * 1000); return; }
  if (g.noise && g.now - g.noise.at < 1500 && dist2d(g.noise.pos, w.pos) < WILD.noise) { say(g, w, 'alert'); w.speed = 0; w.heading = yawTo(w.pos, g.noise.pos); w.moodUntil = g.now + 1500; return; }
  if (dist2d(w.pos, w.home) > 16) walkTo(g, w, w.home[0], w.home[2], spec.walk * 0.6); else stroll(g, w, spec);
}
/** Snorts and scrapes the ground: time to step aside. */
function warn(g, w, t, ms) {
  setMood(w, 'warn', g.now + ms);
  w.target = t; w.speed = 0; w.saidAt = 0;
  say(g, w, 'warn');
}
export function charge(g, w, t) {
  const cfg = w.charge ?? WILD.boar, at = t.seat !== null ? g.truck.pos : t.pos, lead = Math.min(0.5, dist2d(at, w.pos) / cfg.speed) * 0.6;
  setMood(w, 'charge', g.now + cfg.time * 1000);
  w.yaw = w.heading = yawTo(w.pos, [at[0] + t.vel[0] * lead, 0, at[2] + t.vel[2] * lead]);
  w.speed = cfg.speed; w.struck = new Set();
  g.emit({ t: 'atk', id: w.id, k: 'ability' });
  say(g, w, 'charge');
}
export function calmDown(g, w, seconds) {
  w.readyAt = g.now + seconds * 1000;
  if (isAlive(w.target) && dist(w.target.pos, w.pos) < 20) setMood(w, 'attack', g.now + 6000); else setMood(w, 'idle');
}
function runDown(g, w, res) {
  const cfg = w.charge ?? WILD.boar, dir = [-Math.sin(w.yaw), 0, -Math.cos(w.yaw)], v = [dir[0] * cfg.force, 5, dir[2] * cfg.force];
  for (const h of g.players.values()) {
    if (!isPrey(g, h) || !isAlive(h) || h.seat !== null || w.struck.has(h.id) || dist(h.pos, w.pos) > (w.boss ? 2.6 : 1.9)) continue;
    w.struck.add(h.id);
    push(g, h, v);
    damage(g, h, cfg.dmg, { by: w, w: 'boar', p: centre(h) });
  }
  trampleGadgets(g, w, w.pos, 1);
  if (!w.struck.has('truck') && !g.truck.flipped && dist(closestOnTruck(g.truck, w.pos), w.pos) < (w.boss ? 2 : 1.4)) {
    w.struck.add('truck');
    damageTruck(g, cfg.truckDmg * ramGuard(g.truck), w, [v[0] * 0.6, 3, v[2] * 0.6]);
    w.vel[0] *= -0.4; w.vel[2] *= -0.4;
    daze(g, w, w.boss ? cfg.stun : 1.2);
  } else if (res.wall && -(res.wall[0] * dir[0] + res.wall[2] * dir[2]) > 0.6) daze(g, w, cfg.stun);
}
/** Ran its head against something. */
function daze(g, w, seconds) {
  w.stunUntil = g.now + seconds * 1000;
  say(g, w, 'stun');
  calmDown(g, w, seconds + 0.5);
  w.speed = 0;
}

// --- bear ---

function thinkBear(g, w, near, d) {
  const cfg = WILD.bear, spec = specOf(w), run = spec.sprint * 0.75;
  if (live(g) && w.mood !== 'attack' && near && d < AGGRO.bear && near.seat === null && sees(g, w, near)) { setMood(w, 'attack', g.now + ANGER_TIME); w.target = near; }
  if (w.mood === 'attack') {
    if (g.now > w.readyAt && near && d < 12 && live(g)) {
      w.readyAt = g.now + cfg.roarEvery * 1000;
      g.emit({ t: 'roar', id: w.id });
      say(g, w, 'rage');
      const { radius, time, slow: k } = spec.ability;
      for (const h of g.players.values()) if (isPrey(g, h) && isAlive(h) && dist(h.pos, w.pos) <= radius) slow(g, h, time, k);
    }
    if (near && near !== w.target && d < 5) w.target = near;
    if (w.target.seat !== null && isAlive(w.target)) { claw(g, w, run); return; }
    chase(g, w, run);
    return;
  }
  if (!live(g)) { stroll(g, w, spec); return; }
  if (inBed(g) && dist2d(g.truck.pos, w.pos) < cfg.smell && !g.truck.flipped) { claw(g, w, spec.walk); return; }
  const smell = [g.noise, g.blood].filter((s) => s && g.now - s.at < NOISE_TIME && dist2d(s.pos, w.pos) > 6).sort((a, b) => b.at - a.at)[0];
  if (smell) { walkTo(g, w, smell.pos[0], smell.pos[2], spec.walk); return; }
  stroll(g, w, spec);
}
/** Goes for the truck and tears the cargo out. */
function claw(g, w, speed) {
  const cfg = WILD.bear, at = closestOnTruck(g.truck, w.pos);
  if (dist(at, w.pos) > 2.6) { walkTo(g, w, at[0], at[2], speed); return; }
  w.speed = 0; stopWay(w); w.heading = yawTo(w.pos, at);
  if (g.now < w.biteAt) return;
  w.biteAt = g.now + 1900;
  g.emit({ t: 'atk', id: w.id, k: 'primary' });
  const d = [-Math.sin(w.heading), -Math.cos(w.heading)];
  if (inBed(g)) { ejectFromBed(g, cfg.rip, 9); say(g, w, 'steal'); }
  damageTruck(g, cfg.truckDmg, w, [d[0] * 5, 2, d[1] * 5]);
}

// --- orders: what the waves of the co-op send the animals for ---

const BUSY = new Set(['attack', 'charge', 'warn', 'retreat', 'carry', 'raid', 'bomb', 'flee']);
/** w.orders: 'hunt' = goes for the hunters wherever they are, 'shop' = tears the shop down, 'truck' = robs the bed first. False = its own brain decides. */
function ordered(g, w, near, d) {
  if (BUSY.has(w.mood)) return false;
  const spec = specOf(w), run = spec.sprint * 0.75;
  if (w.orders === 'truck' && inBed(g) && !g.truck.flipped) {
    if (w.species === 'wolf') { setMood(w, 'raid', g.now + 15000); raid(g, w, run); } else claw(g, w, run);
    return true;
  }
  if (w.orders === 'shop' && !(near && d < 5 && w.species !== 'rabbit')) { siege(g, w, spec); return true; }
  if (!near || w.species === 'rabbit') return false;
  if (w.species === 'duck') { bombRun(g, w, near); return true; }
  if (d > 34) { walkTo(g, w, near.pos[0], near.pos[2], run); return true; }
  setMood(w, 'attack', g.now + ANGER_TIME);
  w.target = near;
  return false;
}
/** Runs to the shop and takes it apart. */
function siege(g, w, spec) {
  const { x, z } = g.map.shop, ring = 2.5 + w.id % 3, a = w.id * 2.4, to = [x + Math.cos(a) * ring, 0, z + Math.sin(a) * ring];
  if (dist2d(w.pos, [x, 0, z]) > 5.5) { walkTo(g, w, to[0], to[2], spec.sprint * 0.85); return; }
  w.speed = 0; stopWay(w); w.heading = yawTo(w.pos, [x, 0, z]);
  if (g.now < w.biteAt) return;
  w.biteAt = g.now + 1500;
  const arm = ANIMAL_WEAPONS[w.arm];
  if (arm?.type === 'melee') g.emit({ t: 'swing', id: w.id, w: w.arm, c: 0 }); else g.emit({ t: 'atk', id: w.id, k: 'primary' });
  g.mode.onSiege?.(g, w, arm ? arm.truckDmg * 0.35 : specOf(w).atk.dmg * 0.6);
}

// --- weapons of the wildlife ---

/** The chainsaw roars while somebody is near. */
export function saw(g, w, on) {
  if (w.sawing === on) return;
  w.sawing = on;
  g.emit({ t: 'saw', id: w.id, on });
}
/** Short bursts from a gun at the target. */
function shootAt(g, w, arm) {
  const t = w.target;
  if (g.now < w.shotAt || g.now < w.stunUntil || !isAlive(t)) return;
  const o = eyeOf(w), c = centre(t), l = dist(o, c);
  if (w.burst <= 0 && (l > 24 || !sees(g, w, t))) { w.shotAt = g.now + 400; return; }
  if (w.burst <= 0) w.burst = 5;
  w.shotAt = g.now + (--w.burst > 0 ? 180 : 1900 + g.random() * 900);
  const k = 0.07, yaw = Math.atan2(o[0] - c[0], o[2] - c[2]) + (g.random() - 0.5) * k * 2, pitch = Math.atan2(c[1] - o[1], Math.hypot(c[0] - o[0], c[2] - o[2])) + (g.random() - 0.5) * k;
  const d = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  g.emit({ t: 'shot', id: w.id, w: w.arm, o, d: [d] });
  const hit = rayActor(o, d, [...t.pos, t.yaw], specOf(t), isCrouched(t));
  if (hit && t.seat === null && !g.world.blocked(o, c)) damage(g, t, arm.dmg * ANIMAL_GRIP[w.species] * WILD.armScale, { by: w, w: w.arm, p: c });
}

const BRAINS = { rabbit: thinkRabbit, duck: thinkDuck, wolf: thinkWolf, boar: thinkBoar, bear: thinkBear };

function think(g, w) {
  w.thinkAt = g.now + 330 + g.random() * 170;
  if (g.now < w.stunUntil) return;
  const [near, d] = nearestHunter(g, w.pos);
  if (w.brain) w.brain(g, w, near, d);
  else if (!w.orders || !live(g) || !ordered(g, w, near, d)) BRAINS[w.species](g, w, near, d);
  // Keep out of deep water and away from the map edge; ways of the grid already do.
  if (w.speed > 0 && !w.way?.length) {
    const x = w.pos[0] - Math.sin(w.heading) * 5, z = w.pos[2] - Math.cos(w.heading) * 5, { half, waterLevel } = g.map;
    const wet = waterLevel !== null && w.species !== 'duck' && g.map.heightAt(x, z) < waterLevel - 0.5;
    if (Math.abs(x) > half - 4 || Math.abs(z) > half - 4) w.heading = yawTo(w.pos, [0, 0, 0]) + (g.random() - 0.5); else if (wet) w.heading += 1.6 + g.random();
  }
}

// --- every tick ---

function step(g, w) {
  const spec = specOf(w), dt = g.dt, duck = w.species === 'duck', rooted = isRooted(g, w);
  const flying = duck && AIRBORNE.has(w.mood) && !rooted, stunned = g.now < w.stunUntil;
  if (w.speed === 0 && w.grounded && !stunned && !flying && Math.abs(wrap(w.heading - w.yaw)) < 0.05) { w.flags = F.GROUND; return; } // standing still costs nothing

  const p = w.way && nextPoint(w);
  if (p) { w.heading = Math.atan2(w.pos[0] - p[0], w.pos[2] - p[1]); if (!stunned && !rooted) unwedge(g, w); }
  else if (w.way) { stopWay(w); w.speed = 0; w.thinkAt = Math.min(w.thinkAt, g.now + 60); }
  const turn = wrap(w.heading - w.yaw), rate = flying ? 3.2 : 7, leaping = g.now < (w.leapUntil ?? 0) && !w.grounded;
  if (w.mood !== 'charge' && !stunned) w.yaw += Math.max(-rate * dt, Math.min(rate * dt, turn));
  if (rooted) w.vel[0] = w.vel[2] = 0;
  else if (stunned) { if (w.grounded) { const k = Math.max(0, 1 - 6 * dt); w.vel[0] *= k; w.vel[2] *= k; } } else if (!leaping) {
    const k = Math.min(1, 9 * dt), wade = !duck && g.map.waterLevel !== null && w.pos[1] < g.map.waterLevel ? 0.6 : 1;
    const sp = (flying && w.mood === 'flee' ? spec.fly.speed * 0.9 : w.speed) * wade * (p || !w.way ? Math.max(0.25, 1 - Math.abs(turn) * 0.45) : 1);
    w.vel[0] += (-Math.sin(w.yaw) * sp - w.vel[0]) * k;
    w.vel[2] += (-Math.cos(w.yaw) * sp - w.vel[2]) * k;
  }
  if (flying) {
    if ((g.tick + w.id) % 5 === 0) w.floor = Math.max(g.map.waterLevel ?? -1e9, g.world.groundAt(w.pos[0], w.pos[2], w.pos[1] + 0.5));
    const up = w.floor + WILD.duck.alt - w.pos[1];
    w.vel[1] += (Math.max(-3, Math.min(5, up * 1.2)) - w.vel[1]) * Math.min(1, 5 * dt);
  } else if (duck && !w.grounded && !rooted) w.vel[1] = Math.max(-4, w.vel[1] - 8 * dt); // glides down
  else w.vel[1] -= spec.gravity * dt;

  const res = g.world.moveCapsule(w.pos, w.vel, dt, w.boss ? SLIM : spec); // the ways are made for smaller ones
  w.grounded = res.ground;
  if (duck && !flying && g.map.waterLevel !== null && w.pos[1] < g.map.waterLevel - 0.12) { w.pos[1] = g.map.waterLevel - 0.12; w.vel[1] = 0; w.grounded = true; } // swims
  if (w.mood === 'charge' && live(g)) runDown(g, w, res);
  if (res.wall && !rooted) {
    if (flying) w.vel[1] = 5; // over the obstacle
    else {
      w.stuck += dt;
      if (!w.way?.length) w.heading += (w.id % 2 ? 1 : -1) * 3 * dt;
      else if (w.stuck > 0.3 && w.grounded) { w.vel[1] = spec.jump; w.wayTo = null; }
      if (w.stuck > 4) { w.stuck = 0; setMood(w, w.carry !== null ? w.mood : 'idle', w.carry !== null ? w.moodUntil : 0); } // cannot get there
    }
  } else w.stuck = Math.max(0, w.stuck - dt * 0.5);
  w.flags = (w.grounded ? F.GROUND : 0) | (flying || (duck && !w.grounded) ? F.FLY : 0) | (w.speed > spec.walk ? F.SPRINT : 0);
}

function bite(g, w) {
  const t = w.target, spec = specOf(w), { atk } = spec, arm = ANIMAL_WEAPONS[w.arm], l = isAlive(t) ? dist(centre(t), centre(w)) : Infinity;
  if (arm?.type === 'chain') saw(g, w, l < 9);
  if (arm?.type === 'ranged') { shootAt(g, w, arm); if (l > 3) return; }
  const blade = arm && arm.type !== 'ranged', reach = blade ? Math.max(atk.range, arm.range + spec.radius) : atk.range;
  if (g.now < w.biteAt || g.now < w.stunUntil || t?.seat !== null || l > reach + 0.4) return;
  if (g.world.blocked(eyeOf(w), centre(t))) return;
  const leap = g.now < (w.leapUntil ?? 0);
  w.biteAt = g.now + atk.cooldown * 1600;
  w.leapUntil = 0;
  const d = [-Math.sin(w.heading), -Math.cos(w.heading)];
  if (blade && !leap) {
    const grip = ANIMAL_GRIP[w.species] * WILD.armScale, chain = arm.type === 'chain';
    w.biteAt = g.now + (chain ? 300 : arm.cooldown * 1800);
    if (!chain) g.emit({ t: 'swing', id: w.id, w: w.arm, c: 0 });
    push(g, t, [d[0] * arm.force * 0.6, chain ? 0 : 2, d[1] * arm.force * 0.6]);
    damage(g, t, chain ? arm.dps * 0.3 * grip : arm.dmg * grip, { by: w, w: w.arm, p: centre(t) });
    return;
  }
  g.emit({ t: 'atk', id: w.id, k: 'primary' });
  push(g, t, [d[0] * atk.force * 0.6, 2, d[1] * atk.force * 0.6]);
  damage(g, t, leap ? WILD.wolf.pounce.dmg : atk.dmg * WILD.biteScale, { by: w, w: w.species, p: centre(t) });
}

/** Big maps: whoever has lost all hunters is taken away and comes back near them. */
function gather(g) {
  for (const w of g.wildlife.values()) {
    if (w.brain || w.carry !== null || nearestHunter(g, w.pos)[1] < WILD_GONE || nearestHunter(g, w.pos)[0] === null) continue;
    g.wildlife.delete(w.id);
    g.dirtyW = true;
    if (w.sawing) saw(g, w, false);
    if (!w.gold && !w.boss && g.mode.rules.wildlife) { if (w.loot) giveBack(g, w); g.wildQueue.unshift(g.now); continue; }
    const s = hiddenSpot(g, [...g.players.values()].filter((p) => isPrey(g, p)), [45, 95], g.world.map.spawns.wildlife);
    if (s) addWild(g, w.species, [s.x, 0, s.z], { gold: w.gold, boss: w.boss, hp: w.hp, maxHp: w.maxHp, arm: w.arm, orders: w.orders, hurtBy: w.hurtBy, loot: w.loot });
  }
}
export function stepWildlife(g) {
  if (g.zone && g.tick % 20 === 0 && live(g)) gather(g);
  while (g.wildQueue.length && g.wildQueue[0] <= g.now && live(g)) { g.wildQueue.shift(); spawnWild(g); }
  if (g.now >= g.bossAt && live(g)) wakeBoss(g);
  for (const w of g.wildlife.values()) {
    try { oneTick(g, w); } catch (e) { // one confused animal must not stop the match for everybody
      g.fail(`${w.species} (${w.mood})`, e);
      setMood(w, 'idle');
      w.target = null; w.speed = 0;
    }
  }
}
function oneTick(g, w) {
  if (g.now >= w.thinkAt) think(g, w);
  step(g, w);
  if (w.mood === 'attack' && live(g)) { if (!w.brain) bite(g, w); } else if (w.sawing && !w.brain) saw(g, w, false);
}
export function wakeBoss(g) {
  g.bossAt = Infinity;
  const w = spawnWild(g, false, true);
  g.emit({ t: 'msg', m: `Probudil se ${BOSS.name}! Kdo ho složí, vydělá lovcům ${BOSS.reward} $ a ${BOSS.points} body.` });
  g.emit({ t: 'roar', id: w.id });
  return w;
}

const wildFlags = (w) => w.flags | (w.special ? F.BURROW : 0) | (w.carry !== null ? F.CARRY : 0) | (w.sawing ? F.RELOAD : 0);
export const wildRow = (w) => [w.id, r2(w.pos[0]), r2(w.pos[1]), r2(w.pos[2]), r2(w.yaw), 0, wildFlags(w), ANIMAL_IDS.indexOf(w.species), Math.ceil(w.hp)];
export const wildList = (g) => [...g.wildlife.values()].map((w) => ({ id: w.id, s: w.species, gold: w.gold || undefined, boss: w.boss || undefined, arm: w.arm ?? undefined, name: w.name }));
