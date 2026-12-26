// Players without a client. A bot is an ordinary player {bot: true} without a socket: its brain moves it on the server and
// sends the same messages as a client would (`shoot`, `atk`, `act`, `hold`, `buy`...), so the rules are checked in one place.
// Hunters stay together, shoot with human-like delay and error, lift each other up and carry the bag to the shop.
// Animals lie in wait around a hunter, attack together, rob the truck and run when they are weak.
import { AIRDROP, ANIMALS, ANIMAL_WEAPONS, ANIMAL_WEAPON_IDS, BOT, BURROW, EVENTS, F, GADGETS, HUNTER, LOADOUT, MODES, TRUCK, UPGRADES, WEAPONS, WEAPON_IDS, isExplosive, priceOf } from '../shared/defs.js';
import { rayActor } from '../shared/world.js';
import { centre, dist, dist2d, eyeOf, isAlive, isBurrowed, isFoe, isHunter, specOf } from './actors.js';
import { isRooted } from './effects.js';
import { boltAt, dropOf, knownGold } from './events.js';
import { READY, barrelBeside } from './gadgets.js';
import { navOf, nextPoint, routeTo, stopWay, unwedge } from './nav.js';
import { closestOnTruck, rayTruck } from './truck.js';
import { actDriver, fetchTruck, thinkDriver } from './botDriver.js';

const DEG = Math.PI / 180, TAU = Math.PI * 2;
const SEE = 70, FOV = -0.1;        // metres; cosine of the half angle of view
const FORGET = 3500;                             // ms for which a lost enemy is still searched for
const MAX_LOOKS = 3;                             // rays per thought
const STANDING = 12000;                          // ms after which a friend who stands still is left alone
const LEASH = 11, SHOP_BUY = 13;
const BORED = 7000, GIVE_UP = 25000, DETOUR = 4000; // ms: standing around on the way to something, how long it is left alone then, and how long the bot walks somewhere else
const ON_FOOT = new Set(['bag', 'revive', 'right', 'hold', 'flee', 'sell', 'ammo', 'search', 'explore', 'board', 'fetch', 'fight', 'zone', 'eat', 'steal', 'dig', 'strike', 'lurk', 'roam', 'crate', 'gold']);
const HIDE = [5000, 11000];                      // ms at the start of a hunt on a big map in which an animal keeps out of sight: at least, and at most on top
const SPECIES = ['wolf', 'wolf', 'wolf', 'boar', 'boar', 'boar', 'bear', 'bear', 'duck', 'duck', 'rabbit'];
const NO_BUY = new Set(['mine', 'c4', 'crossbow', 'musket', 'railgun', 'ducknade', 'pistol']); // too clumsy or too deadly in the hands of a bot
/** Metres from the edge of the hunting ground, negative inside. */
export const outside = (g, pos) => (g.zone ? Math.hypot(pos[0] - g.zone.x, pos[2] - g.zone.z) - g.zone.r : -1);
const yawTo = (a, b) => Math.atan2(a[0] - b[0], a[2] - b[2]);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const wrapDir = (yaw, pitch) => { const c = Math.cos(pitch); return [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c]; };

function freshBrain(g) {
  return {
    game: g, thinkAt: 0, life: -1, phase: '', round: '', buyAt: 0, bought: 0, speed: 0, strafe: 0, strafeAt: 0, back: false, grounded: true, stuck: 0,
    target: null, visible: false, reactAt: 0, seenAt: 0, seenPos: null, aimYaw: 0, aimPitch: 0, errYaw: 0, errPitch: 0, errAt: 0,
    gun: null, mag: {}, reloadUntil: 0, nextShot: 0, burst: 0, busy: null, job: '', goal: null, goalUntil: 0,
    swing: null, combo: 0, nextSwing: 0, abilityAt: 0, specialAt: 0, dash: null, stamina: 7, flying: false, stage: 'lurk', stageUntil: 0, angle: 0, fleeUntil: 0, fleeAgain: 0, floor: 0, roamUntil: 0, rest: null, hideUntil: 0,
  };
}
const isSolo = (g) => MODES[g.mode.id].solo === true;
const levelOf = (g) => BOT.levels[g.settings.botLevel] ?? BOT.levels.normal;
/** Normal distribution, roughly. */
const bell = (g) => (g.random() + g.random() + g.random() - 1.5) * 1.15;

export function stepBots(g) {
  for (const p of g.players.values()) {
    if (p.bot) try { step(g, p); } catch (e) { g.fail(p.name, e); p.brain = null; } // starts to think afresh
    else if (Math.abs(p.vel[0]) + Math.abs(p.vel[2]) > 1) p.movedAt = g.now;
  }
}

function step(g, p) {
  const b = p.brain?.game === g ? p.brain : (p.brain = freshBrain(g)), { phase } = g.match, round = `${g.match.half}/${g.match.round}`;
  if (b.round !== round) { b.round = round; b.bought = 0; b.buyAt = g.now + 700 + g.random() * 5000; b.goal = null; b.mag = {}; newLife(g, p, b); }
  if (b.life !== p.spawnedAt) newLife(g, p, b);
  const trading = phase === 'prep' || (p.st === 'dead' && !isHunter(p) && phase === 'live');
  if (isSolo(g) && phase === 'live') soloTrade(g, p, b); else if (trading && g.now > b.buyAt && b.bought < 5) { b.bought++; b.buyAt = g.now + 500 + g.random() * 900; if (isHunter(p)) shopHunter(g, p); else shopAnimal(g, p, b); }
  if (p.st === 'dead' && !b.died) { b.died = true; if (isSolo(g)) { b.bought = 0; b.buyAt = g.now + 400 + g.random() * 900; } } else if (p.st === 'alive') b.died = false;
  if (!isAlive(p)) { p.vel[0] = p.vel[2] = 0; if (p.st === 'down') move(g, p, b, 0, 0); return; }
  if (p.travel) { p.vel[0] = p.vel[2] = 0; return; }
  if (phase !== 'live') { idle(g, p, b, phase); return; }
  if (dodge(g, p, b)) return;
  if (g.now >= b.thinkAt) {
    b.thinkAt = g.now + 260 + g.random() * 120;
    if (g.now < b.roamUntil) roam(g, p, b); else if (isHunter(p)) thinkHunter(g, p, b); else thinkAnimal(g, p, b);
    watch(g, p, b);
    if (p.travel) { p.vel[0] = p.vel[2] = 0; return; } // has just gone into a burrow
  }
  if (isHunter(p)) actHunter(g, p, b); else actAnimal(g, p, b);
}
/**
 * Whatever goes wrong with a plan (a carcass on a ledge, a way that ends at a fence), nobody stands in one place for long:
 * the thing is left alone for a while and the bot walks somewhere else first. In a truck that does not move it gets out.
 */
function watch(g, p, b) {
  const s = b.rest, t = g.truck, seated = p.seat !== null;
  const calm = p.hold || p.stunUntil > g.now || isRooted(g, p) || !seated && !ON_FOOT.has(b.job) || b.job === 'lurk' && !p.way?.length || !isHunter(p) && p.carry !== null;
  if (!s || calm || dist2d(s.pos, p.pos) > 2.5) { b.rest = { pos: [...p.pos], at: g.now }; return; }
  if (g.now - s.at < BORED * (seated ? 1.7 : b.job === 'fight' && b.visible ? 1.5 : 1)) return;
  b.rest = null;
  if (p.seat !== null) {
    if (p.seat === 0 && t.vel.some((v) => Math.abs(v) > 1)) return;
    b.noDrive = b.noRide = g.now + GIVE_UP;
    g.message(p, { t: 'act', a: 'exit' });
    b.wheel = null;
    return;
  }
  if (b.busy) (b.skip ??= new Map()).set(b.busy, g.now + GIVE_UP);
  release(g, p, b);
  b.goal = null; b.roamUntil = g.now + DETOUR;
  if (!b.visible) b.target = null;
  if (b.job === 'fetch' || b.job === 'board') b.noDrive = b.noRide = g.now + GIVE_UP;
  stopWay(p);
  roam(g, p, b);
}
const skipped = (g, b, what) => (b.skip?.get(what) ?? 0) > g.now;
/** A few steps to somewhere else. */
function roam(g, p, b) {
  b.job = 'roam';
  if (p.way?.length) return;
  const nav = navOf(g.world), lim = g.map.half - 10;
  for (let i = 0; i < 6; i++) {
    const a = g.random() * TAU, r = 10 + g.random() * 14, at = nav.standable(clampTo(p.pos[0] + Math.sin(a) * r, lim), clampTo(p.pos[2] + Math.cos(a) * r, lim));
    if (at && (i > 3 || nav.clear(p.pos[0], p.pos[2], at[0], at[1]))) { routeTo(g, p, at[0], at[1]); return; }
  }
}
const clampTo = (v, lim) => Math.max(-lim, Math.min(lim, v));
/** Everybody for himself: hunters shop right after a respawn, and some try the other side after a death. */
function soloTrade(g, p, b) {
  if (g.now < b.buyAt || b.bought >= 3 || p.st === 'alive' && g.now - p.spawnedAt > 8000) return;
  b.bought++; b.buyAt = g.now + 500 + g.random() * 700;
  if (p.st === 'dead' && b.bought === 1 && g.random() < 0.3) { g.message(p, { t: 'species', s: isHunter(p) ? SPECIES[Math.floor(g.random() * SPECIES.length)] : 'hunter' }); return; }
  if (p.st === 'alive' && isHunter(p)) shopHunter(g, p); else if (p.st === 'dead' && !isHunter(p) && p.nextRole === 'animal') shopAnimal(g, p, b);
}
function newLife(g, p, b) {
  b.life = p.spawnedAt;
  Object.assign(b, { thinkAt: g.now + g.random() * 400, target: null, visible: false, busy: null, swing: null, dash: null, stamina: 7, flying: false, stage: 'lurk', stageUntil: g.now + 25000, angle: (g.random() - 0.5) * 2.6 + Math.PI, fleeUntil: 0, speed: 0, strafe: 0, grounded: true, reloadUntil: 0 });
  p.way = p.wayTo = null;
  if (isSolo(g)) { b.bought = 0; b.buyAt = g.now + 300 + g.random() * 500; b.mag = {}; if (p.st === 'alive') { b.gun = null; b.held = null; } return; }
  if (!isHunter(p) && p.st === 'alive') b.bought = Math.max(b.bought, g.match.phase === 'live' ? 9 : 0); else if (p.st === 'alive') b.gun = null;
}
/** Before the hunt: hunters shuffle around the shop, animals look for a place to hide. */
function idle(g, p, b, phase) {
  if (phase !== 'prep') { move(g, p, b, 0, 0); return; }
  if (g.now > b.goalUntil) {
    b.goalUntil = g.now + 2500 + g.random() * 5000;
    if (isHunter(p) && !isSolo(g)) {
      const s = g.map.shop, a = g.random() * TAU, r = 3 + g.random() * (LEASH - 5);
      if (g.random() < 0.6) routeTo(g, p, s.x + Math.cos(a) * r, s.z + Math.sin(a) * r);
    } else if (g.random() < 0.5) routeTo(g, p, p.pos[0] + (g.random() - 0.5) * 24, p.pos[2] + (g.random() - 0.5) * 24);
  }
  walk(g, p, b, specOf(p).walk * 0.6);
}

// --- body ---

/** Walks along the way; the body looks where it goes unless `face` is given. */
function walk(g, p, b, speed, face = null) {
  const to = nextPoint(p);
  if (!to) { move(g, p, b, 0, 0); if (face !== null) turn(g, p, b, face); return; }
  const dir = Math.atan2(p.pos[0] - to[0], p.pos[2] - to[1]);
  unwedge(g, p);
  turn(g, p, b, face ?? dir);
  move(g, p, b, dir, speed);
}
function turn(g, p, b, yaw, pitch = 0) {
  const max = levelOf(g).turn * DEG * g.dt, d = wrap(yaw - p.yaw);
  p.yaw = wrap(p.yaw + Math.max(-max, Math.min(max, d)));
  p.pitch += Math.max(-max, Math.min(max, pitch - p.pitch));
  return Math.abs(d);
}
/** One tick of movement in direction dir (yaw) at the given speed. */
function move(g, p, b, dir, speed) {
  if (p.seat !== null) return;
  const spec = specOf(p), hunter = isHunter(p), { dt } = g, wade = g.map.waterLevel !== null && p.pos[1] < g.map.waterLevel ? 0.6 : 1;
  let k = wade * (p.carry !== null ? 0.75 : 1) * (g.now < p.slowUntil ? p.slowK : 1);
  if (hunter) k *= (WEAPONS[b.gun]?.move ?? 1) * (g.now < p.stunUntil ? ANIMAL_WEAPONS.pan.stunMove : 1); else k *= ANIMAL_WEAPONS[ANIMAL_WEAPON_IDS[p.w]]?.move ?? 1;
  if (isRooted(g, p)) { k = 0; b.dash = null; p.vel[0] = p.vel[2] = 0; }
  const v = p.vel, q = Math.min(1, (b.grounded ? 10 : 2.2) * dt);
  if (b.dash) for (let i = 0; i < 3; i++) { if (b.dash.v[i] !== null) v[i] = b.dash.v[i]; } else {
    v[0] += (-Math.sin(dir) * speed * k - v[0]) * q; v[2] += (-Math.cos(dir) * speed * k - v[2]) * q;
  }
  if (b.flying && !isRooted(g, p)) { if (!b.dash) v[1] += (Math.max(-4, Math.min(6, (b.floor + b.alt - p.pos[1]) * 1.5)) - v[1]) * Math.min(1, 5 * dt); } else if (!(b.dash?.v[1] != null)) v[1] -= spec.gravity * dt;
  if (hunter && g.match.phase === 'prep' && MODES[g.mode.id].leash) keepAtShop(g, p);
  const res = g.world.moveCapsule(p.pos, v, dt, spec);
  b.grounded = res.ground;
  if (res.wall) {
    b.stuck += dt;
    if (b.flying) v[1] = 5;
    else if (b.stuck > 0.25 && res.ground && speed) { v[1] = spec.jump; p.wayTo = null; if (b.stuck > 1.5) { b.stuck = 0; b.strafe = -b.strafe; b.goal = null; stopWay(p); } }
    if (b.dash?.type === 'charge' || b.dash?.type === 'dive') b.dash = null;
  } else b.stuck = Math.max(0, b.stuck - dt * 0.5);
  if (b.dash && (g.now > b.dash.until || (b.dash.type !== 'charge' && res.ground && g.now > b.dash.from + 150))) b.dash = null;
  p.placedUntil = 0;
  p.flags = (res.ground ? F.GROUND : 0) | (b.flying ? F.FLY : 0) | (speed > spec.walk + 0.5 ? F.SPRINT : 0) | (b.dash ? F.ABILITY : 0) | (hunter && b.visible ? F.AIM : 0) | (hunter && g.now < b.reloadUntil ? F.RELOAD : 0);
}
function keepAtShop(g, p) {
  const s = g.map.shop, x = p.pos[0] - s.x, z = p.pos[2] - s.z, l = Math.hypot(x, z);
  if (l > LEASH && p.vel[0] * x + p.vel[2] * z > 0) p.vel[0] = p.vel[2] = 0;
}

/** Is a in sight? The truck hides what is behind it. */
function sees(g, p, a) {
  const o = eyeOf(p), c = centre(a);
  if (g.world.blocked(o, c)) return false;
  if (p.seat !== null || a.seat != null || g.truck.flipped || Math.min(dist2d(g.truck.pos, p.pos), dist2d(g.truck.pos, a.pos)) > 25) return true;
  const l = dist(o, c), d = [(c[0] - o[0]) / l, (c[1] - o[1]) / l, (c[2] - o[2]) / l];
  return rayTruck(g.truck, o, d, l) === Infinity;
}

// --- hunters ---

/** One purchase per call: a better gun, then the vest, upgrades and dynamite. */
function shopHunter(g, p) {
  const price = (x) => priceOf(x, g.match.event), guns = p.slots.slice(0, LOADOUT.guns).filter(Boolean), best = Math.max(...guns.map((id) => WEAPONS[id].price));
  const buy = (kind, id) => g.message(p, { t: 'buy', kind, id });
  const list = WEAPON_IDS.filter((id) => !NO_BUY.has(id) && !isExplosive(id) && !p.guns.includes(id) && price(WEAPONS[id].price) <= p.money && WEAPONS[id].price > best * 1.25);
  if (list.length && g.random() < 0.85) {
    const top = list.sort((a, b) => WEAPONS[b].price - WEAPONS[a].price).slice(0, 5);
    buy('weapon', top[Math.floor(g.random() * top.length)]);
    return;
  }
  for (const id of ['vest', 'dmg', 'acc', 'reload']) {
    const cost = UPGRADES[id].prices[p.up[id]];
    if (cost && price(cost) <= p.money && g.random() < 0.6) { buy('upgrade', id); return; }
  }
  if (!p.guns.includes('dynamite') && price(WEAPONS.dynamite.price) <= p.money && g.random() < 0.5) buy('weapon', 'dynamite');
}

const shotsLeft = (p, id) => p.ammo[id] ?? 0;
/** Damage per second a gun deals at a distance, about as much as a bot gets out of it. */
function worth(id, d) {
  const w = WEAPONS[id], [a, c, min] = w.falloff;
  if (w.range && d > w.range - 1) return 0;
  const far = d <= a ? 1 : d >= c ? min : 1 - (1 - min) * (d - a) / (c - a), cone = w.pellets > 1 ? Math.min(1, 9 / d) : 1;
  const time = (w.mag - 1) * 60 / w.rpm + w.reload * 0.6 + 0.1;
  return w.dmg * w.pellets * w.mag * far * cone / time * (w.kind === 'projectile' ? 0.5 : 1);
}
function chooseGun(g, p, d, target) {
  let best = null, score = -1;
  for (const id of p.guns) {
    if (isExplosive(id) || shotsLeft(p, id) <= 0) continue;
    let v = worth(id, d);
    if (WEAPONS[id].proj?.root) v = target && !target.wild && d < 16 && !isRooted(g, target) && g.now > (target.rootAgain ?? 0) ? 1e4 : 0;
    if (id === p.brain.gun) v *= 1.25; // does not juggle
    if (v > score) { score = v; best = id; }
  }
  return best ?? p.guns[0] ?? null;
}
const lowAmmo = (p) => p.guns.every((id) => isExplosive(id) || shotsLeft(p, id) <= WEAPONS[id].mag);

function look(g, p, b) {
  const list = [], range = EVENTS[g.match.event?.id]?.see ?? SEE, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), hurt = g.now - p.hurtAt < 1500;
  g.eachActor((a) => {
    if (!isFoe(g, p, a) || !isAlive(a) || isBurrowed(a)) return;
    const x = a.pos[0] - p.pos[0], z = a.pos[2] - p.pos[2], d = Math.hypot(x, z);
    if (d > range || (d > (hurt ? 25 : 10) && (x * fx + z * fz) / d < FOV && a !== b.target)) return;
    const mad = a.wild && ['attack', 'charge', 'bomb', 'warn'].includes(a.mood);
    list.push([a, d - (a.wild ? mad ? 14 : 0 : 20) - (a === b.target ? 6 : 0) - (d < 6 ? 25 : 0) - (a.boss ? 10 : 0) - (a.gold ? 25 : 0)]);
  });
  list.sort((x, y) => x[1] - y[1]);
  for (let i = 0; i < Math.min(MAX_LOOKS, list.length); i++) if (sees(g, p, list[i][0])) return list[i][0];
  return null;
}
function thinkHunter(g, p, b) {
  const seen = look(g, p, b), lvl = levelOf(g);
  if (seen) {
    if (seen !== b.target || !b.visible && g.now - b.seenAt > 1200) { b.reactAt = g.now + lvl.react * (700 + g.random() * 600); b.settle = g.now; }
    b.target = seen; b.seenAt = g.now; b.seenPos = [...seen.pos];
  } else if (!isAlive(b.target ?? p) || g.now - b.seenAt > FORGET) b.target = null;
  b.visible = !!seen;
  b.barrel = seen && lvl.barrels && (!seen.wild || seen.boss || seen.species === 'bear') ? barrelBeside(g, seen.pos, p) : null; // an explosion instead of ten bullets
  if (b.target) b.gun = g.now < b.reloadUntil ? b.gun : chooseGun(g, p, dist(b.target.pos, p.pos), b.target); else b.gun ??= chooseGun(g, p, 20, null);
  p.w = Math.max(0, WEAPON_IDS.indexOf(b.gun));

  const near = b.visible ? dist(b.target.pos, p.pos) : Infinity, danger = b.visible && (!b.target.wild ? near < 25 : near < 9);
  if (p.seat === 0) { thinkDriver(g, p, b); return; }
  if (p.seat !== null) { // rides along; gets out when the driver is gone
    if (g.truck.seats[0] === null || g.truck.flipped) g.message(p, { t: 'act', a: 'exit' });
    b.job = 'ride';
    return;
  }
  b.job = '';
  const mate = [...g.players.values()].filter((q) => isHunter(q) && !isFoe(g, p, q) && q.st === 'down' && q.online && dist2d(q.pos, p.pos) < 45 && !skipped(g, b, q) && !claimed(g, p, q)).sort((x, y) => dist2d(x.pos, p.pos) - dist2d(y.pos, p.pos))[0];
  if (mate && !(danger && near < 9)) { errand(g, p, b, 'revive', mate, mate.pos, 2.2, () => hold(g, p, b, 'revive', mate.id)); return; }
  const flipped = g.truck.flipped && dist2d(g.truck.pos, p.pos) < 25 && p.carry === null && !danger && !skipped(g, b, g.truck) && !claimed(g, p, g.truck);
  if (!(flipped && p.hold?.k === 'right') && (danger || p.hold?.k !== 'crate')) release(g, p, b); // letting go starts it all over
  if (danger) { b.job = 'fight'; return; }
  const { shop } = g.map, atShop = dist2d(p.pos, [shop.x, 0, shop.z]);
  if (p.carry !== null) { if (!fetchTruck(g, p, b)) { b.job = 'sell'; routeTo(g, p, shop.x, shop.z); } return; }
  if (atShop < SHOP_BUY && lowAmmo(p) && p.money >= 60) g.message(p, { t: 'buy', kind: 'ammo' });
  if (flipped) { errand(g, p, b, 'right', g.truck, g.truck.pos, 4, () => hold(g, p, b, 'right')); return; }
  if (toCrate(g, p, b)) return;
  const c = nearestBag(g, p);
  if (c) { errand(g, p, b, 'bag', c, c.pos, 2.4, () => { g.message(p, { t: 'act', a: 'pickup', id: c.id }); b.busy = null; }); return; }
  if (lowAmmo(p) && p.money >= 60) { b.job = 'ammo'; routeTo(g, p, shop.x, shop.z); return; }
  if (b.visible) { b.job = 'fight'; return; }
  if (b.target && b.seenPos) { b.job = 'search'; routeTo(g, p, b.seenPos[0], b.seenPos[2]); return; }
  if (board(g, p) || fetchTruck(g, p, b) || toZone(g, p, b)) return;
  const gold = knownGold(g);
  if (gold && dist2d(gold, p.pos) < 160 && dist2d(gold, p.pos) > 12) { b.job = 'gold'; routeTo(g, p, gold[0], gold[2]); return; }
  explore(g, p, b);
}
/** Out of the circle in which lightning is about to strike. */
function dodge(g, p, b) {
  const s = p.seat === null && !p.travel ? boltAt(g, p.pos) : null;
  if (!s) return false;
  if (p.hold) release(g, p, b);
  move(g, p, b, yawTo(s.p, p.pos), specOf(p).sprint);
  return true;
}
/** To the crate from the plane, at most two of each side. */
function toCrate(g, p, b) {
  const d = dropOf(g), way = d ? dist2d(d.p, p.pos) : Infinity;
  if (way > 150 || skipped(g, b, d)) return false;
  let others = 0;
  for (const q of g.players.values()) if (q !== p && q.brain?.busy === d && isAlive(q) && !isFoe(g, p, q) && dist2d(d.p, q.pos) < way) others++;
  if (others > 1) return false;
  if (way < AIRDROP.reach) b.rest = null; // waits for it to come down
  errand(g, p, b, 'crate', d, d.p, 1.8, () => { if (g.now >= d.land) hold(g, p, b, 'crate', d.id); });
  return true;
}
const claimed = (g, p, what) => { for (const q of g.players.values()) if (q !== p && q.brain?.busy === what && isAlive(q)) return true; return false; };
function errand(g, p, b, job, what, pos, reach, done) {
  b.job = job; b.busy = what;
  if (dist2d(pos, p.pos) <= reach) { stopWay(p); done(); } else routeTo(g, p, pos[0], pos[2]);
}
function hold(g, p, b, k, id = null) { if (p.hold?.k !== k) g.message(p, { t: 'hold', k, id, on: true }); b.job = 'hold'; }
function release(g, p, b) { b.busy = null; if (p.hold) g.message(p, { t: 'hold', on: false }); }
/** Out of reach for a bot, which walks on the ground. */
const onRoof = (g, c) => c.pos[1] - g.map.heightAt(c.pos[0], c.pos[2]) > 2.2;
/** A dead animal worth the walk. */
function nearestBag(g, p) {
  let best = null, d = 60;
  for (const c of g.carcasses.values()) {
    if (c.where !== 'ground' || onRoof(g, c) || skipped(g, p.brain, c)) continue;
    const l = dist2d(c.pos, p.pos);
    if (l < d && !claimed(g, p, c)) { d = l; best = c; }
  }
  return best;
}
/** The hunt has moved to another district: after it, by the truck when it is near (see botDriver), else on foot. */
function toZone(g, p, b) {
  if (outside(g, p.pos) < 25) return false;
  b.job = 'zone';
  const z = g.zone, l = dist2d(p.pos, [z.x, 0, z.z]) || 1, k = z.r * 0.6 / l;
  routeTo(g, p, z.x + (p.pos[0] - z.x) * k, z.z + (p.pos[2] - z.z) * k);
  return true;
}
/** Gets into the truck when a friend drives it up. */
function board(g, p) {
  const t = g.truck, driver = g.players.get(t.seats[0]), free = [1, 2, 3].find((i) => t.seats[i] === null);
  if (g.now < (p.brain.noRide ?? 0) || !driver || isFoe(g, p, driver) || t.flipped || free === undefined || dist2d(t.pos, p.pos) > 22 || Math.hypot(t.vel[0], t.vel[2]) > 3) return false;
  if (dist(t.pos, p.pos) < TRUCK.enterRange) g.message(p, { t: 'act', a: 'enter', seat: free }); else { p.brain.job = 'board'; routeTo(g, p, t.pos[0], t.pos[2]); }
  return true;
}
/** The first hunter follows tracks of the game, the others stay around him. */
function explore(g, p, b) {
  b.job = 'explore';
  const team = [...g.players.values()].filter((q) => isHunter(q) && !isFoe(g, p, q) && isAlive(q) && (q.seat === null || !q.bot));
  const lead = team.find((q) => !q.bot && q.seat === null && g.now - (q.movedAt ?? -1e9) < STANDING) ?? team.find((q) => q.bot) ?? p;
  if (lead !== p && dist2d(lead.pos, p.pos) > 9) {
    const a = p.id * 2.4;
    routeTo(g, p, lead.pos[0] + Math.cos(a) * 5, lead.pos[2] + Math.sin(a) * 5);
    return;
  }
  if (b.goal && g.now < b.goalUntil && dist2d(b.goal, p.pos) > 6) { routeTo(g, p, b.goal[0], b.goal[2]); return; }
  let best = null, score = Infinity;
  g.eachActor((a) => {
    if (!isFoe(g, p, a) || !isAlive(a)) return;
    const v = dist2d(a.pos, p.pos) + dist2d(a.pos, [g.map.shop.x, 0, g.map.shop.z]) * 0.3 - (a.wild ? a.boss ? 40 : 0 : 15) + g.random() * 25;
    if (v < score) { score = v; best = a; }
  });
  if (!best) return;
  const lim = g.map.half - 5, blur = () => (g.random() - 0.5) * 16; // tracks, not a radar
  b.goal = [Math.max(-lim, Math.min(lim, best.pos[0] + blur())), 0, Math.max(-lim, Math.min(lim, best.pos[2] + blur()))];
  b.goalUntil = g.now + 9000;
  routeTo(g, p, b.goal[0], b.goal[2]);
}

function actHunter(g, p, b) {
  if (p.seat === 0) { actDriver(g, p, b); return; }
  const t = b.visible && isAlive(b.target ?? p) ? b.target : null, w = WEAPONS[b.gun];
  let face = null;
  if (t && w) face = aimAt(g, p, b, t, w);
  const free = b.job === 'fight' || b.job === '';
  if (p.seat !== null) return;
  if (b.job === 'hold') { move(g, p, b, 0, 0); if (face === null) turn(g, p, b, p.yaw); return; }
  if (!free || !t) { walk(g, p, b, t ? HUNTER.walk : HUNTER.sprint * (b.job === 'explore' ? 0.72 : 0.92), face); return; }
  // Keeps the distance that suits the gun and never stands still.
  const d = dist2d(t.pos, p.pos), best = w.range ? 7 : w.pellets > 1 ? 9 : w.scope ? 38 : w.cat === 'samopaly' ? 15 : 23, to = yawTo(p.pos, t.pos);
  if (g.now > b.strafeAt) { b.strafeAt = g.now + 500 + g.random() * 1100; b.strafe = g.random() < 0.5 ? -1 : 1; }
  const melee = t.species !== 'duck' && d < 9;
  if (d < 2.4 && g.now > b.abilityAt) { b.abilityAt = g.now + 900; g.message(p, { t: 'atk', k: 'kick', o: p.pos, d: wrapDir(to, 0) }); }
  if (d > best + 8 && !melee) { if (!p.way?.length) routeTo(g, p, t.pos[0], t.pos[2]); walk(g, p, b, HUNTER.walk, face); return; }
  stopWay(p);
  const dir = to + (melee || d < best - 5 ? Math.PI - b.strafe * 0.6 : b.strafe * Math.PI / 2);
  move(g, p, b, dir, melee ? HUNTER.sprint * 0.8 : HUNTER.walk * 0.75);
}

/** Turns the gun to the target and shoots when it is about right. Returns the yaw. */
function aimAt(g, p, b, t, w) {
  const lvl = levelOf(g), o = eyeOf(p), c = centre(t), d = dist(o, c) || 1, fly = w.proj ? d / w.proj.speed : 0;
  if (g.now > b.errAt) { // the hand wanders; it gets steadier the longer the target is watched
    b.errAt = g.now + 160 + g.random() * 160;
    const lateral = Math.hypot(t.vel[0], t.vel[2]), k = lvl.err * (1 + lateral / 14) * (1 + Math.max(0, 1 - (g.now - b.reactAt) / 1200)) * (w.scope ? 0.6 : 1) * DEG;
    b.errYaw = bell(g) * k; b.errPitch = bell(g) * k * 0.7;
  }
  const x = c[0] + t.vel[0] * fly - o[0], y = c[1] + (t.vel[1] > 3 ? 0 : t.vel[1] * fly) + (w.proj ? w.proj.gravity * fly * fly / 2 : 0) - o[1], z = c[2] + t.vel[2] * fly - o[2];
  const yaw = Math.atan2(-x, -z) + b.errYaw, pitch = Math.atan2(y, Math.hypot(x, z)) + b.errPitch, off = turn(g, p, b, yaw, pitch);
  if (off < 5 * DEG && g.now > b.reactAt && g.now > b.nextShot && g.now > b.reloadUntil && !p.hold && p.carry === null && p.seat !== 0 && g.now > p.stunUntil) fire(g, p, b, t, w, o, d, lvl);
  return yaw;
}
function fire(g, p, b, t, w, o, d, lvl) {
  let id = b.gun, dir = wrapDir(p.yaw, p.pitch);
  if (w.range && d > w.range) return;
  for (const q of g.players.values()) { // a mate in the line of fire
    if (q === p || !isHunter(q) || isFoe(g, p, q) || !isAlive(q) || q.seat !== null) continue;
    const hit = rayActor(o, dir, [...q.pos, q.yaw], HUNTER, false);
    if (hit && hit.dist < d) return;
  }
  if (p.guns.includes('dynamite') && shotsLeft(p, 'dynamite') > 0 && d > 11 && d < 22 && !t.wild && g.random() < 0.06) {
    id = 'dynamite'; dir = wrapDir(p.yaw, p.pitch + 0.12 + d * 0.012);
    g.message(p, { t: 'shoot', w: id, o, d: [dir] });
    b.nextShot = g.now + 1200;
    return;
  }
  const mag = b.mag[id] ??= Math.min(w.mag, shotsLeft(p, id));
  if (mag <= 0) {
    if (shotsLeft(p, id) <= 0) { b.gun = chooseGun(g, p, d, t); return; }
    b.reloadUntil = g.now + w.reload * 1000 * (1 - UPGRADES.reload.step * p.up.reload);
    b.mag[id] = Math.min(w.mag, shotsLeft(p, id));
    g.message(p, { t: 'reload', w: id });
    return;
  }
  b.mag[id]--;
  if (b.barrel?.state === READY && w.kind === 'hitscan' && !w.flame && g.random() < 0.6 && !mateNear(g, p, b.barrel.p)) {
    const at = b.barrel, v = [at.p[0] - o[0], at.p[1] + 0.5 - o[1], at.p[2] - o[2]], l = Math.hypot(...v), dir = v.map((x) => x / l);
    g.message(p, { t: 'shoot', w: id, o, d: [dir], hits: g.random() < lvl.barrels ? [{ id: `g${at.i}`, part: 'body', n: 1 }] : [] });
    b.nextShot = g.now + 60000 / w.rpm + lvl.gap * 900;
    return;
  }
  const cone = (w.spread * 0.4 + w.aimSpread * 0.6) * (1 - UPGRADES.acc.step * p.up.acc) * DEG, dirs = [], hits = {};
  for (let i = 0; i < w.pellets; i++) {
    const a = g.random() * TAU, r = Math.sqrt(g.random()) * cone, q = wrapDir(p.yaw + Math.cos(a) * r, p.pitch + Math.sin(a) * r);
    dirs.push(q);
    if (w.kind !== 'hitscan') continue;
    const hit = rayActor(o, q, [...t.pos, t.yaw], specOf(t), false);
    if (hit) hits[hit.part] = (hits[hit.part] ?? 0) + 1;
  }
  g.message(p, { t: 'shoot', w: id, o, d: dirs, hits: Object.entries(hits).map(([part, n]) => ({ id: t.id, part, n })) });
  b.burst = b.burst > 0 ? b.burst - 1 : 4 + Math.floor(g.random() * 6);
  const pause = w.auto && !w.flame && b.burst === 0 && d > 10 ? 280 + g.random() * 300 : 0, own = w.auto ? 0 : lvl.gap * (600 + g.random() * 900);
  b.nextShot = g.now + (w.burst ? 60000 / w.rpm * (b.burst % 3 ? 1 : 4) : 60000 / w.rpm) + pause + own;
}

/** Is a friend, or the truck with one, too close to a barrel? */
function mateNear(g, p, pos) {
  for (const q of g.players.values()) if (q !== p && isHunter(q) && !isFoe(g, p, q) && isAlive(q) && dist(q.pos, pos) < GADGETS.barrel.radius + 0.5) return true;
  return false;
}

// --- animals ---

function shopAnimal(g, p, b) {
  if (b.bought === 1 && !(p.carry !== null)) {
    const mates = [...g.players.values()].filter((q) => q !== p && !isHunter(q)).map((q) => q.nextSpecies);
    let s = p.nextSpecies;
    for (let i = 0; i < 3; i++) { s = SPECIES[Math.floor(g.random() * SPECIES.length)]; if (!mates.includes(s)) break; }
    g.message(p, { t: 'species', s });
    return;
  }
  const fits = Object.keys(ANIMAL_WEAPONS).filter((id) => {
    const w = ANIMAL_WEAPONS[id];
    return w.price > 0 && w.price <= p.money + 0 && !p.arms.includes(id) && (p.nextSpecies !== 'duck' || w.type === 'ranged') && !p.arms.some((x) => ANIMAL_WEAPONS[x].price > w.price && p.arms.length > 1);
  });
  if (fits.length && g.random() < 0.8) g.message(p, { t: 'buy', kind: 'arm', id: fits[Math.floor(g.random() * fits.length)] });
}

function prey(g, p) {
  let best = null, score = Infinity;
  for (const h of g.players.values()) {
    if (!isFoe(g, p, h) || !isAlive(h) || isBurrowed(h)) continue;
    let alone = 20, busy = 0;
    for (const q of g.players.values()) {
      if (q === h) continue;
      if (isFoe(g, p, q) && isAlive(q)) alone = Math.min(alone, dist2d(q.pos, h.pos)); else if (q.brain?.target === h) busy++;
    }
    const v = dist2d(h.pos, p.pos) - alone + h.hp * 0.15 + (h.seat !== null ? 20 : 0) - Math.min(2, busy) * 6;
    if (v < score) { score = v; best = h; }
  }
  return best;
}
const cargo = (g) => { for (const c of g.carcasses.values()) if (c.where === 'bed') return c; return null; };
function guard(g, me, pos) { let d = Infinity; for (const h of g.players.values()) if (isFoe(g, me, h) && isAlive(h)) d = Math.min(d, dist2d(h.pos, pos)); return d; }
function runAway(g, p, from, metres) {
  const a = yawTo(from, p.pos) + (g.random() - 0.5), lim = g.map.half - (g.zone ? 16 : 5), c = (v) => Math.max(-lim, Math.min(lim, v));
  routeTo(g, p, c(p.pos[0] - Math.sin(a) * metres), c(p.pos[2] - Math.cos(a) * metres));
}

function thinkAnimal(g, p, b) {
  const spec = specOf(p), t = b.target = prey(g, p), lvl = levelOf(g);
  b.visible = !!t && dist2d(t.pos, p.pos) < 45 && sees(g, p, t);
  b.job = '';
  if (b.hides !== b.round) { b.hides = b.round; b.hideUntil = g.now + HIDE[0] + g.random() * HIDE[1]; }
  if (spec.fly) b.roofed = g.world.groundAt(p.pos[0], p.pos[2]) > p.pos[1] + spec.height + 0.2;
  if (b.flying || spec.fly) b.floor = Math.max(g.map.waterLevel ?? -1e9, g.world.groundAt(p.pos[0], p.pos[2], p.pos[1] + 0.5));
  if (!t) { if (!p.way?.length) runAway(g, p, [0, 0, 0], 10); return; }
  const d = dist2d(t.pos, p.pos), weak = p.hp < spec.hp * 0.3;
  if (p.hold && (b.visible && d < 10 || !dropOf(g))) release(g, p, b);
  if (!spec.fly && p.carry === null && !weak && d > 14 && toCrate(g, p, b)) return;
  if (g.zone && g.now < b.hideUntil && d > 45 && !b.visible && g.now - p.hurtAt > 1500 && g.mode.id === 'teams') { b.job = 'hide'; if (!p.way?.length && g.random() < 0.25) routeTo(g, p, p.pos[0] + (g.random() - 0.5) * 20, p.pos[2] + (g.random() - 0.5) * 20); return; }
  if (g.zone && (d > 95 || weak && d < 40) && dig(g, p, b, t, weak)) return;
  if (p.carry !== null) { b.job = 'flee'; if (guard(g, p, p.pos) < 26) { if (!p.way?.length) runAway(g, p, t.pos, 30); } else stopWay(p); return; }
  if (weak && d < 25 && g.now > b.fleeAgain) { b.fleeUntil = g.now + 4500; b.fleeAgain = g.now + 16000; stopWay(p); }
  if (g.now < b.fleeUntil) { b.job = 'flee'; if (!p.way?.length) runAway(g, p, t.pos, 32); if (spec.special.type === 'burrow' && d < 12) special(g, p, b); return; }
  if (spec.carry && d > 7) {
    const c = cargo(g), at = c && !g.truck.flipped ? closestOnTruck(g.truck, p.pos) : null;
    if (at && dist2d(at, p.pos) < 90 && guard(g, p, g.truck.pos) > 9 && Math.hypot(g.truck.vel[0], g.truck.vel[2]) < 2) {
      b.job = 'steal';
      if (dist(at, p.pos) < 2.8) g.message(p, { t: 'act', a: 'steal', id: c.id }); else routeTo(g, p, at[0], at[2]);
      return;
    }
    for (const x of g.carcasses.values()) {
      if (x.where !== 'ground' || onRoof(g, x) || dist2d(x.pos, p.pos) > 30 || skipped(g, b, x) || guard(g, p, x.pos) < 15 || claimed(g, p, x)) continue;
      errand(g, p, b, 'eat', x, x.pos, 2.4, () => g.message(p, { t: 'act', a: 'pickup', id: x.id }));
      return;
    }
  }
  b.busy = null;
  if (b.stage === 'lurk') {
    // Waits out of sight beside or behind the hunter until a friend is there too, or until it gets bored.
    const ready = [...g.players.values()].filter((q) => q !== p && !isFoe(g, p, q) && isAlive(q) && dist2d(q.pos, t.pos) < 32).length;
    if (d > 40) b.stageUntil = g.now + 3500 + g.random() * 3500;
    if (d < 9 || g.now > b.stageUntil || (ready && d < 26) || g.now - p.hurtAt < 800) { b.stage = 'strike'; b.stageUntil = g.now + 13000 + lvl.bold * 5000; }
    const r = 20, a = t.yaw + b.angle;
    if (b.stage === 'lurk') { b.job = 'lurk'; routeTo(g, p, t.pos[0] - Math.sin(a) * r, t.pos[2] - Math.cos(a) * r); return; }
  } else if (g.now > b.stageUntil) { b.stage = 'lurk'; b.stageUntil = g.now + 4000; b.angle = (g.random() - 0.5) * 2.6 + Math.PI; }
  b.job = 'strike';
  const at = t.seat !== null ? closestOnTruck(g.truck, p.pos) : t.pos;
  routeTo(g, p, at[0], at[2]);
}

/** Takes a burrow when that shortens a long way, or to get away. Returns whether it is on its way to one. */
function dig(g, p, b, t, away) {
  const { burrows } = g.map;
  if (!burrows || p.carry !== null || b.flying || g.now < p.burrowAt || p.flags & F.FLY) return false;
  let from = -1, near = away ? 14 : 30, to = -1, best = away ? -40 : dist2d(t.pos, p.pos) - 45;
  burrows.forEach((q, i) => { const l = Math.hypot(q.x - p.pos[0], q.z - p.pos[2]); if (l < near) { near = l; from = i; } });
  if (from < 0) return false;
  burrows.forEach((q, i) => {
    if (i === from) return;
    const l = Math.hypot(q.x - t.pos[0], q.z - t.pos[2]), v = away ? -Math.min(l, 120) : l;
    if (l > 28 && v < best) { best = v; to = i; }
  });
  if (to < 0) return false;
  if (near < BURROW.reach) g.message(p, { t: 'act', a: 'burrow', to }); else { b.job = away ? 'flee' : 'dig'; routeTo(g, p, burrows[from].x, burrows[from].z); }
  return true;
}

function actAnimal(g, p, b) {
  const t = b.target, spec = specOf(p);
  if (b.job === 'hide' && !b.dash && (b.grounded || !spec.fly)) { b.flying = false; walk(g, p, b, spec.walk * 0.7); return; }
  if (spec.fly) { fly(g, p, b, spec); return; }
  const d = t && isAlive(t) ? dist2d(t.pos, p.pos) : Infinity, close = d < 9 && b.visible && b.job === 'strike';
  if (b.dash) { move(g, p, b, p.yaw, spec.sprint); touch(g, p, b); return; }
  if (isBurrowed(p)) { walk(g, p, b, spec.special.speed); return; }
  if (b.job === 'hold') { move(g, p, b, 0, 0); return; }
  if (b.job === 'flee' || b.job === 'steal' || b.job === 'eat' || b.job === 'crate') { arm(g, p, b, null); walk(g, p, b, spec.sprint * 0.95); return; }
  if (!t) { walk(g, p, b, spec.walk); return; }
  const face = b.visible && d < 28 ? yawTo(p.pos, t.pos) : null;
  fight(g, p, b, t, d, spec);
  if (b.dash) return;
  const reach = (ANIMAL_WEAPONS[b.held]?.range ?? spec.atk.range) * 0.7;
  if (close && d < reach) { turn(g, p, b, face); move(g, p, b, face + Math.PI / 2, spec.walk * 0.4 * (p.id % 2 ? 1 : -1)); return; }
  if (close) { stopWay(p); turn(g, p, b, face); if (g.now > b.strafeAt) { b.strafeAt = g.now + 350 + g.random() * 500; b.strafe = (g.random() - 0.5) * 1.5; } move(g, p, b, face + (d > 4 ? b.strafe : 0), spec.sprint * 0.95); return; }
  walk(g, p, b, b.job === 'lurk' && d < 34 ? spec.walk : spec.sprint * 0.95, null);
}

/** Takes a weapon into the paws. */
function arm(g, p, b, id) {
  if (b.held === id) return;
  if (p.saw) g.message(p, { t: 'saw', on: false });
  b.held = id;
  p.w = id ? ANIMAL_WEAPON_IDS.indexOf(id) : 0;
}
function chooseArm(p, d, b) {
  const far = d > 5;
  let best = null, score = -1;
  for (const id of p.arms) {
    const w = ANIMAL_WEAPONS[id];
    if (far !== (w.type === 'ranged') || (id === 'pitchfork' && p.fork) || (id === 'chainsaw' && !p.saw && p.fuel < 1.5)) continue;
    if (w.price + (id === b.held ? 200 : 0) > score) { score = w.price + (id === b.held ? 200 : 0); best = id; }
  }
  return best ?? (far ? b.held && p.arms.includes(b.held) ? b.held : null : null);
}
function fight(g, p, b, t, d, spec) {
  const lvl = levelOf(g), dir = () => { const o = eyeOf(p), c = centre(t), l = dist(o, c) || 1; return [(c[0] - o[0]) / l, (c[1] - o[1]) / l, (c[2] - o[2]) / l]; };
  if (b.swing) { // the blow that was announced a moment ago
    if (g.now < b.swing.at) return;
    const { id, c } = b.swing;
    b.swing = null;
    g.message(p, { t: 'swing', w: id, o: p.pos, d: dir(), c });
    return;
  }
  if (!b.visible) { if (p.saw) g.message(p, { t: 'saw', on: false }); return; }
  useAbility(g, p, b, t, d, spec);
  if (b.dash) return;
  arm(g, p, b, chooseArm(p, d, b));
  const w = ANIMAL_WEAPONS[b.held], reach = (w?.range ?? spec.atk.range) + 0.2;
  if (w?.type === 'ranged') { shootArm(g, p, b, t, d, w, lvl); return; }
  if (w?.type === 'chain') { if (d < 5 && !p.saw) g.message(p, { t: 'saw', on: true }); else if (d > 7 && p.saw) g.message(p, { t: 'saw', on: false }); p.pitch = Math.asin(Math.max(-0.9, Math.min(0.9, dir()[1]))); return; }
  if (d > reach || g.now < b.nextSwing || Math.abs(wrap(yawTo(p.pos, t.pos) - p.yaw)) > 0.6) return;
  const slack = lvl.gap * (500 + g.random() * 2500);
  if (!w) { b.nextSwing = g.now + spec.atk.cooldown * 1000 + slack; g.message(p, { t: 'atk', k: 'primary', o: p.pos, d: dir() }); return; }
  const c = w.combo && g.now - b.nextSwing < 450 ? b.combo = (b.combo + 1) % w.combo.length : b.combo = 0;
  b.nextSwing = g.now + (w.windup + w.cooldown) * 1000 + slack;
  b.swing = { id: b.held, c, at: g.now + w.windup * 1000 };
  g.message(p, { t: 'wind', w: b.held, c });
}
function shootArm(g, p, b, t, d, w, lvl) {
  if (d > w.falloff[1] * 0.7 || g.now < b.nextShot || Math.abs(wrap(yawTo(p.pos, t.pos) - p.yaw)) > 0.3) return;
  const mag = b.mag[b.held] ??= w.mag;
  if (mag <= 0) { b.mag[b.held] = w.mag; b.nextShot = g.now + w.reload * 1000; return; }
  b.mag[b.held]--;
  const o = eyeOf(p), c = centre(t), k = lvl.err * DEG, yaw = Math.atan2(o[0] - c[0], o[2] - c[2]) + bell(g) * k, pitch = Math.atan2(c[1] - o[1], d) + bell(g) * k * 0.7;
  const dirs = [];
  let n = 0;
  for (let i = 0; i < w.pellets; i++) {
    const a = g.random() * TAU, r = Math.sqrt(g.random()) * w.spread * DEG, q = wrapDir(yaw + Math.cos(a) * r, pitch + Math.sin(a) * r);
    dirs.push(q);
    if (rayActor(o, q, [...t.pos, t.yaw], specOf(t), false)) n++;
  }
  g.message(p, { t: 'shoot', w: b.held, o, d: dirs, hits: n ? [{ id: t.id, part: 'body', n }] : [] });
  b.nextShot = g.now + 60000 / w.rpm * (w.auto ? 1.1 : 1.8);
}

function dash(g, p, b, type, seconds, v) {
  b.dash = { type, from: g.now, until: g.now + seconds * 1000, v, hit: new Set() };
  if (v[1] !== null) { p.vel[1] = v[1]; b.dash.v[1] = type === 'dive' ? v[1] : null; b.grounded = false; }
}
function useAbility(g, p, b, t, d, spec) {
  const ab = spec.ability, f = [-Math.sin(p.yaw), -Math.cos(p.yaw)], facing = Math.abs(wrap(yawTo(p.pos, t.pos) - p.yaw)) < 0.25;
  special(g, p, b, t, d);
  if (g.now < b.abilityAt || !b.grounded || isRooted(g, p)) return;
  const use = () => { b.abilityAt = g.now + ab.cooldown * (1050 + g.random() * 500); g.message(p, { t: 'atk', k: 'ability', o: p.pos, d: wrapDir(p.yaw, 0) }); };
  if (ab.type === 'pounce' && facing && d > 4 && d < 9.5) { use(); dash(g, p, b, 'pounce', 0.9, [f[0] * ab.forward, ab.up, f[1] * ab.forward]); }
  else if (ab.type === 'charge' && facing && d > 4 && d < 16) { use(); dash(g, p, b, 'charge', ab.time, [f[0] * ab.speed, null, f[1] * ab.speed]); }
  else if (ab.type === 'leap' && facing && d > 9 && d < 22) { use(); dash(g, p, b, 'leap', 0.8, [f[0] * ab.forward, ab.up * 0.7, f[1] * ab.forward]); }
  else if (ab.type === 'roar' && d < ab.radius * 0.8) use();
}
function special(g, p, b, t = b.target, d = 0) {
  const sp = specOf(p).special;
  if (g.now < b.specialAt || p.special) return;
  const near = (r) => d < r;
  if (sp.type === 'howl' ? !near(30) : sp.type === 'tough' ? !(near(10) && g.now - p.hurtAt < 1500) : sp.type === 'quake' ? !(near(sp.radius * 0.7) && b.grounded) : sp.type === 'burrow' ? b.job !== 'flee' || !b.grounded : true) return;
  b.specialAt = g.now + sp.cooldown * (1050 + g.random() * 600);
  g.message(p, { t: 'atk', k: 'special', o: p.pos, d: wrapDir(p.yaw, 0) });
}
/** What a pounce, a charge or a dive meets. */
function touch(g, p, b) {
  const { type, hit } = b.dash ?? {};
  if (!type || type === 'leap') return;
  for (const h of g.players.values()) {
    if (!isFoe(g, p, h) || !isAlive(h) || h.seat !== null || hit.has(h.id) || dist(centre(h), centre(p)) > 2) continue;
    hit.add(h.id);
    g.message(p, { t: 'atkhit', k: type, id: h.id });
    if (type !== 'charge') { p.vel[0] *= 0.2; p.vel[2] *= 0.2; b.dash = null; return; }
  }
  if (hit.has('truck') || g.truck.flipped || dist(closestOnTruck(g.truck, p.pos), p.pos) > 1.3) return;
  hit.add('truck');
  g.message(p, { t: 'atkhit', k: type, id: 'truck' });
  p.vel[0] *= -0.4; p.vel[2] *= -0.4;
  b.dash = null;
}

/** Ducks: over the hunter, drop, turn around, dive now and then, rest on the ground when tired. */
function fly(g, p, b, spec) {
  const t = b.target, max = spec.fly.stamina;
  if (!t || b.roofed) { b.flying = false; walk(g, p, b, spec.walk); return; } // out of the house on foot
  const at = t.seat !== null ? g.truck.pos : t.pos, d = dist2d(at, p.pos);
  if (b.flying) { b.stamina -= g.dt; if (b.stamina <= 0) b.flying = false; } else if (b.grounded) {
    b.stamina = Math.min(max, b.stamina + spec.fly.recover * g.dt);
    if (b.stamina >= max * 0.9 && !isRooted(g, p)) { b.flying = true; p.vel[1] = 5; }
  } else { p.vel[1] = Math.max(p.vel[1], -3); b.stamina = Math.min(max, b.stamina + spec.fly.recover * 0.25 * g.dt); }
  b.alt = 8 + (p.id % 3) * 1.5;
  if (b.dash) { move(g, p, b, p.yaw, 0); touch(g, p, b); return; }
  const away = !b.flying && d < 25 || b.job === 'flee', to = yawTo(p.pos, at), ahead = Math.abs(wrap(to - p.yaw)) < 1;
  if (away) turn(g, p, b, to + Math.PI); else if (d > 9 || ahead) turn(g, p, b, to);
  if (b.visible && d < 24 && p.arms.some((id) => ANIMAL_WEAPONS[id].type === 'ranged')) { arm(g, p, b, p.arms.find((id) => ANIMAL_WEAPONS[id].type === 'ranged')); shootArm(g, p, b, t, d, ANIMAL_WEAPONS[b.held], levelOf(g)); }
  move(g, p, b, p.yaw, b.flying ? spec.fly.speed : spec.walk);
  if (!b.flying || !b.visible && t.seat === null) return;
  if (d < 2.6 && g.now > b.abilityAt) { b.abilityAt = g.now + spec.ability.cooldown * (1050 + g.random() * 500); g.message(p, { t: 'atk', k: 'ability', o: p.pos, d: [0, -1, 0] }); return; }
  const h = p.pos[1] - at[1];
  if (t.seat !== null || d < 7 || d > 17 || h < 5 || g.now < b.specialAt || p.pos[1] - b.floor < 2 || p.flags & F.GROUND) return;
  const { speed, cooldown, time } = spec.special, l = Math.hypot(d, h - 0.6), err = 1 + bell(g) * 0.12;
  b.specialAt = g.now + cooldown * (1100 + g.random() * 900);
  g.message(p, { t: 'atk', k: 'special', o: p.pos, d: [0, -1, 0] });
  if (p.moveHit?.type === 'dive') dash(g, p, b, 'dive', time, [(at[0] - p.pos[0]) / l * speed * err, -(h - 0.6) / l * speed, (at[2] - p.pos[2]) / l * speed * err]);
}
