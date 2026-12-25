// Weapons that animals carry: swings, the chainsaw, the pan's shield, the thrown pitchfork, bat reflections. Data in ANIMAL_WEAPONS.
import { ANIMAL_GRIP, ANIMAL_LOADOUT, ANIMAL_WEAPONS, ANIMAL_WEAPON_IDS, COMBO_TIME, F, sawFuel } from '../shared/defs.js';
import { dirVec, has, int, r2, rv, takeToken, vec } from './protocol.js';
import { centre, dist, eyeOf, isAlive, isBurrowed, isFoe, isHunter } from './actors.js';
import { damage, eachInCone, inCone, push, LAG_SLACK, RATE_SLACK } from './combat.js';
import { closestOnTruck, damageTruck } from './truck.js';
import { launchFork, reflectNear, removeProjectile } from './projectiles.js';

const REFLECT_TIME = 200;   // ms for which a swung bat sends projectiles back: their picture on the client is late
const BLOCKED_EVERY = 120;  // ms between `blocked` events of one pan
const TRUCK_CONE = 15;      // degrees added against the truck, which is easy to touch
const EARLY = 0.1;          // seconds a combo step may come before the cooldown is over

/** Everything that ends with a life, a species or the connection. Weapons themselves stay. */
export function freshArmState() {
  return { fuel: ANIMAL_WEAPONS.chainsaw.fuel, saw: null, blocking: false, forkBack: 0, swung: null, windAt: -1e9, reflect: null, stunUntil: 0, stunAgain: 0, blockedAt: 0 };
}
export function resetArms(p) { p.arms = [ANIMAL_LOADOUT.startWeapon]; Object.assign(p, freshArmState()); }

export const gripOf = (p) => ANIMAL_GRIP[p.species];
export const armOf = (p) => ANIMAL_WEAPON_IDS[p.w] ?? 'natural';
export const forkAway = (g, p) => g.now < p.forkBack;
/** Can the animal use this weapon now? Returns its data or null. */
function usable(g, p, id, types) {
  if (isHunter(p) || !isAlive(p) || isBurrowed(p) || !has(ANIMAL_WEAPONS, id) || !p.arms.includes(id)) return null;
  const w = ANIMAL_WEAPONS[id];
  return types.includes(w.type) && !(id === 'pitchfork' && forkAway(g, p)) ? w : null;
}
export const rangedArm = (g, p, id) => usable(g, p, id, ['ranged']);

/** The weapon in hand as the client reports it; one that is not owned counts as empty paws. */
export function holdArm(g, p, index) {
  const id = ANIMAL_WEAPON_IDS[int(index, 0, ANIMAL_WEAPON_IDS.length - 1) || 0];
  p.w = p.arms.includes(id) ? ANIMAL_WEAPON_IDS.indexOf(id) : 0;
  const held = armOf(p);
  if (held !== 'chainsaw') stopSaw(g, p);
  if (held !== 'pan') p.blocking = false;
}

/** Flags of an animal that the server knows itself. */
export const armFlags = (p) => (p.blocking ? F.AIM : 0) | (p.saw ? F.RELOAD : 0);

// --- melee ---

/** `wind`: a swing starts. Everybody sees it before it lands. */
export function onWind(g, p, m) {
  if (!usable(g, p, m.w, ['melee']) || !takeToken(p.fire.wind ??= {}, g.now, RATE_SLACK / ANIMAL_WEAPONS[m.w].cooldown, 2)) return;
  announce(g, p, m.w, comboStep(g, p, m.w, m.c));
}
function announce(g, p, id, c) {
  p.windAt = g.now;
  p.blocking = false;
  g.emit({ t: 'swing', id: p.id, w: id, c });
}

/** Which step of the combo this swing may be: the claimed one if it follows the last swing in time, else the first. */
function comboStep(g, p, id, claimed) {
  const w = ANIMAL_WEAPONS[id], last = p.swung, c = int(claimed, 0, 9) || 0;
  if (!w.combo || !c || !last || last.w !== id || c !== (last.c + 1) % w.combo.length) return 0;
  const t = (g.now - last.at) / 1000;
  return t >= w.cooldown * 0.6 - EARLY && t <= w.cooldown + w.windup + COMBO_TIME ? c : 0;
}

/** `swing` message: the moment of contact. */
export function onSwing(g, p, m) {
  const w = usable(g, p, m.w, ['melee']), d = dirVec(m.d);
  if (!w || !d || p.seat !== null || !takeToken(p.fire[m.w] ??= {}, g.now, RATE_SLACK / w.cooldown, 1.5)) return;
  const c = comboStep(g, p, m.w, m.c);
  if (g.now - p.windAt > (w.windup + 0.5) * 1000) announce(g, p, m.w, c); // the windup message was missing
  p.windAt = -1e9;
  p.blocking = false;
  p.swung = { w: m.w, c, at: g.now };
  if (g.match.phase !== 'live') return;
  const grip = gripOf(p), dmg = w.dmg * grip * (w.combo?.[c] ?? 1), force = w.force * grip;
  if (w.reflect) p.reflect = { until: g.now + REFLECT_TIME, d, range: w.range, cone: w.cone };
  let hit = false;
  eachInCone(g, p, d, w.range, w.cone, (a) => {
    if (!isFoe(g, p, a)) return;
    hit = true;
    const at = centre(a); // light blades keep the hunter in reach for the rest of the combo
    push(g, a, [d[0] * force, force < 8 ? force * 0.4 : Math.min(7, 2 + force * 0.2), d[2] * force]);
    if (w.stun && !a.wild) stun(g, a, w);
    damage(g, a, dmg, { by: p, w: m.w, p: at });
  });
  if (cutTruck(g, p, d, w, w.truckDmg * grip, w.force * 0.3)) hit = true;
  if (!hit) clash(g, p, d, w.range);
}

function cutTruck(g, p, d, w, amt, force) {
  if (g.truck.flipped) return false;
  const eye = eyeOf(p), t = closestOnTruck(g.truck, eye);
  if (inCone(eye, d, t, t[1], t[1], w.range + LAG_SLACK, w.cone + TRUCK_CONE) === Infinity) return false;
  damageTruck(g, amt, p, [d[0] * force, force * 0.4, d[2] * force]);
  return true;
}

/** Nothing soft in reach: sparks where the blade meets a wall. */
function clash(g, p, d, range) {
  const wall = g.world.raycast(eyeOf(p), d, range);
  if (wall && wall.tag !== 'ground') g.emit({ t: 'clash', id: p.id, p: rv(wall.point) });
}

function stun(g, a, w) {
  if (g.now < a.stunAgain) return;
  a.stunUntil = g.now + w.stun * 1000;
  a.stunAgain = a.stunUntil + w.stunAgain * 1000;
  g.emit({ t: 'stun', id: a.id, time: w.stun });
}

// --- pan ---

/** `block` message. */
export function onBlock(g, p, m) {
  p.blocking = m.on === true && p.seat === null && usable(g, p, 'pan', ['melee']) !== null;
  if (p.blocking) { p.w = ANIMAL_WEAPON_IDS.indexOf('pan'); stopSaw(g, p); }
}
/** Share of a bullet that gets through: a pan held up covers the front. from = where it came from. */
export function shield(g, a, from) {
  if (!a.blocking) return 1;
  const w = ANIMAL_WEAPONS.pan, x = from[0] - a.pos[0], z = from[2] - a.pos[2], l = Math.hypot(x, z) || 1;
  if ((-Math.sin(a.yaw) * x - Math.cos(a.yaw) * z) / l < Math.cos(w.blockCone * Math.PI / 180)) return 1;
  if (g.now - a.blockedAt >= BLOCKED_EVERY) {
    a.blockedAt = g.now;
    const c = centre(a), r = 0.8;
    g.emit({ t: 'blocked', id: a.id, p: rv([c[0] + x / l * r, c[1], c[2] + z / l * r]) });
  }
  return 1 - w.block;
}

// --- chainsaw ---

/** `saw` message: the trigger is pulled or let go. */
export function onSaw(g, p, m) {
  if (m.on !== true) { stopSaw(g, p); return; }
  const w = usable(g, p, 'chainsaw', ['chain']);
  if (!w || p.saw || p.seat !== null || p.fuel < (p.sawDry ? w.restart : 0.1)) return;
  p.w = ANIMAL_WEAPON_IDS.indexOf('chainsaw');
  p.sawDry = false;
  p.saw = { cutAt: g.now + w.spinup * 1000 };
  g.emit({ t: 'saw', id: p.id, on: true });
}
export function stopSaw(g, p) {
  if (!p.saw) return;
  p.saw = null;
  g.emit({ t: 'saw', id: p.id, on: false });
}
function runSaw(g, p) {
  const w = ANIMAL_WEAPONS.chainsaw;
  p.fuel = sawFuel(p.fuel, p.saw !== null, g.dt);
  if (!p.saw) return;
  if (!usable(g, p, 'chainsaw', ['chain']) || p.seat !== null) { stopSaw(g, p); return; }
  if (g.match.phase === 'live' && g.now >= p.saw.cutAt) {
    // Whole bites on a fixed beat, whatever the length of the tick.
    const n = Math.min(3, 1 + Math.floor((g.now - p.saw.cutAt) / (w.tick * 1000))), grip = gripOf(p) * w.tick * n;
    p.saw.cutAt += n * w.tick * 1000;
    const cp = Math.cos(p.pitch), d = [-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp];
    eachInCone(g, p, d, w.range, w.cone, (a) => {
      if (!isFoe(g, p, a)) return;
      push(g, a, [d[0] * w.force, 0, d[2] * w.force]);
      damage(g, a, w.dps * grip, { by: p, w: 'chainsaw', p: centre(a) });
    });
    cutTruck(g, p, d, w, w.truckDps * grip, 0.3);
  }
  if (p.fuel <= 0) { p.sawDry = true; stopSaw(g, p); }
}

// --- pitchfork ---

/** `toss` message: the pitchfork flies and comes back after a while, or at once when its owner steps to it. */
export function onToss(g, p, m) {
  const w = usable(g, p, 'pitchfork', ['melee']), d = dirVec(m.d);
  let o = vec(m.o, 500);
  if (!w || !d || !o || p.seat !== null || (g.match.phase !== 'live' && g.match.phase !== 'prep')) return;
  if (dist(o, p.pos) > 8) o = eyeOf(p);
  p.forkBack = g.now + w.thrown.recover * 1000;
  p.w = 0;
  p.fork = launchFork(g, p, w, o, d, w.thrown.dmg * gripOf(p), w.truckDmg * gripOf(p));
}
function recoverFork(g, p) {
  if (!p.fork) return;
  const w = ANIMAL_WEAPONS.pitchfork.thrown, { fork } = p;
  if (g.now < p.forkBack && !(fork.stuck && isAlive(p) && dist(fork.pos, p.pos) <= w.pickup)) return;
  takeFork(g, p);
  g.emit({ t: 'fork', id: p.id });
}
function takeFork(g, p) {
  if (!p.fork) return;
  removeProjectile(g, p.fork);
  p.fork = null;
  p.forkBack = 0;
}

// --- every tick ---

export function stepArms(g) {
  for (const p of g.players.values()) {
    if (isHunter(p)) continue;
    if (p.saw || p.fuel < ANIMAL_WEAPONS.chainsaw.fuel) runSaw(g, p);
    if (p.fork) recoverFork(g, p);
    if (p.reflect) {
      if (g.now > p.reflect.until || !isAlive(p)) p.reflect = null;
      else reflectNear(g, p, p.reflect);
    }
  }
}

/** Death, respawn, another species, the end of a round, a lost connection. */
export function endArms(g, p) {
  stopSaw(g, p);
  takeFork(g, p);
  Object.assign(p, freshArmState());
}
export const fuelShare = (p) => r2(p.fuel / ANIMAL_WEAPONS.chainsaw.fuel);
