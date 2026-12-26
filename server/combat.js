// Damage, hitscan shots, melee, kicks, abilities and explosions.
import { ANIMAL_WEAPONS, MOUNTED, WEAPONS, HUNTER, ANIMALS, UPGRADES } from '../shared/defs.js';
import { dirVec, int, isObj, has, rv, r2, takeToken, vec } from './protocol.js';
import { centre, dist, eyeOf, heightOf, inPlay, isAlive, isBurrowed, isFoe, isHunter, nameOf, specOf } from './actors.js';
import { kickCarcass } from './carcasses.js';
import { closestOnTruck, damageTruck, leaveSeat, ramGuard } from './truck.js';
import { launch, launchPoop } from './projectiles.js';
import { hearNoise, provoke } from './ai.js';
import { useSpecial } from './specials.js';
import { ignite, slow } from './effects.js';
import { blastGadgets, shootGadget, strikeGadgets } from './gadgets.js';
import { gripOf, rangedArm, shield } from './arms.js';

export const LAG_SLACK = 0.6;       // metres added to melee range: clients see others in the past
const TRUCK_BULLET = 0.15;   // share of bullet damage the truck takes
const TRUCK_BITE = 0.3;      // share of a bite without its own truckDmg
export const RATE_SLACK = 1.5;
const RANGE_SLACK = 2;       // metres added to the reach of a flame: both sides move
const ABILITY_WINDOW = { pounce: 1.6, charge: 1.6 }; // seconds in which atkhit is accepted

export const dmgBonus = (p) => (isHunter(p) ? 1 + UPGRADES.dmg.step * p.up.dmg : 1);

/** Knock an actor. Players add it on their client, wildlife and bots are moved here. */
export function push(g, a, v) {
  if (a.wild) {
    const k = a.boss ? 0.3 : 1;
    for (let i = 0; i < 3; i++) a.vel[i] += v[i] * k;
    if (!a.boss) a.stunUntil = Math.max(a.stunUntil, g.now + 400);
  } else if (a.bot) { if (a.seat === null) for (let i = 0; i < 3; i++) a.vel[i] += v[i]; } else g.emit({ t: 'push', id: a.id, v: rv(v) });
}

/** Apply damage after the mode's team rules. src = {by: actor|null, w, part?, p?, blast?: true for explosions}. */
export function damage(g, a, raw, { by = null, w = null, part = 'body', p = null, blast = false }) {
  if (g.match.phase !== 'live' || !isAlive(a)) return;
  if (a.travel) return; // deep under the ground
  if (isBurrowed(a)) { if (!blast) return; raw *= ANIMALS[a.species].special.blast; } else if (a.special?.type === 'tough') raw *= 1 - ANIMALS[a.species].special.reduce;
  const amt = Math.min(a.hp, Math.round(raw * (by ? g.mode.damageScale(g, by, a, w, part) : 1)));
  if (!(amt > 0)) return;
  a.hp -= amt;
  a.hurtAt = g.now;
  g.stats?.hit(a, by, amt, w, part, blast);
  const ev = { t: 'dmg', id: a.id, by: by?.id ?? null, amt, hp: r2(a.hp), part };
  if (p) ev.p = rv(p);
  if (has(ANIMAL_WEAPONS, w)) ev.w = w;
  g.emit(ev);
  if (by) g.mode.onDamage(g, a, by, amt);
  if (a.wild && by) provoke(g, a, by);
  if (a.hp <= 0) g.defeat(a, by, w);
}

function falloff(w, d) {
  const [a, b, min] = w.falloff;
  return d <= a ? 1 : d >= b ? min : 1 - (1 - min) * ((d - a) / (b - a));
}

/** The machine gun on the bed, for whoever sits behind it. */
const mountedGun = (g, p) => (g.truck.up.gun && p.seat === MOUNTED.seat && !g.truck.flipped ? MOUNTED : null);

/** `shoot` message, from hunters and from animals with a ranged weapon. */
export function onShoot(g, p, m) {
  if (!isAlive(p) || g.now < p.stunUntil) return;
  const hunter = isHunter(p), mounted = m.w === MOUNTED.id, w = hunter ? mounted ? mountedGun(g, p) : (has(WEAPONS, m.w) && p.guns.includes(m.w) ? WEAPONS[m.w] : null) : rangedArm(g, p, m.w);
  if (!w) return;
  const dirs = Array.isArray(m.d) && m.d.length >= 1 && m.d.length <= w.pellets ? m.d.map(dirVec) : null;
  let o = vec(m.o, 500);
  if (!o || !dirs || dirs.includes(null)) return;
  if (p.seat === 0) return; // the driver has both hands on the wheel
  const rate = w.rpm / 60 * RATE_SLACK;
  if (!takeToken(p.fire[m.w] ??= {}, g.now, rate, Math.max(w.burst ?? 2, rate * 0.4))) return;
  if (hunter && !mounted) { // animals only have a magazine, which their client counts
    if (!(p.ammo[m.w] > 0)) return;
    p.ammo[m.w]--;
  }
  if (dist(o, p.pos) > 8) o = eyeOf(p);
  hearNoise(g, p, w.silent ? 7 : 28);

  if (w.kind === 'projectile') { launch(g, p, m.w, o, dirs[0]); return; }
  g.emit({ t: 'shot', id: p.id, w: m.w, o: rv(o), d: dirs.map((d) => d.map((x) => Math.round(x * 1000) / 1000)) });

  if (!Array.isArray(m.hits)) return;
  let left = w.pierce ? Infinity : w.pellets;
  const seen = new Set();
  for (const h of m.hits.slice(0, 16)) {
    if (!isObj(h) || left <= 0) continue;
    const n = Math.min(left, int(h.n ?? 1, 0, w.pellets) || 0);
    const key = `${h.id}:${h.part}`; // a target can be hit once in the head and once in the body
    if (n <= 0 || seen.has(key)) continue;
    seen.add(key);
    left -= n;
    const base = w.dmg * n * (hunter ? dmgBonus(p) : gripOf(p));
    if (h.id === 'truck') {
      const d = dirs[0];
      damageTruck(g, base * TRUCK_BULLET, p, [d[0] * 0.2, 0, d[2] * 0.2]);
      continue;
    }
    if (typeof h.id === 'string') { shootGadget(g, p, h.id, o, dirs[0], base * falloff(w, 0)); continue; }
    const a = g.actor(h.id);
    if (!a || a === p || !inPlay(a) || isBurrowed(a)) continue;
    const far = dist(o, a.pos);
    if (w.range && far > w.range + RANGE_SLACK) continue;
    const cover = isFoe(g, p, a) ? shield(g, a, o) : 1, head = h.part === 'head' && cover === 1;
    damage(g, a, base * cover * (head ? w.head : 1) * falloff(w, far), { by: p, w: m.w, part: head ? 'head' : 'body', p: centre(a) });
    if (w.burn && cover === 1 && g.match.phase === 'live') ignite(g, a, p, m.w, w.burn);
  }
}

/** Is actor/point segment [low, high] at (x, z) inside the cone? Returns the distance or Infinity. */
export function inCone(eye, d, target, low, high, range, coneDeg) {
  const y = Math.max(low, Math.min(high, eye[1]));
  const v = [target[0] - eye[0], y - eye[1], target[2] - eye[2]];
  const l = Math.hypot(v[0], v[1], v[2]);
  if (l > range) return Infinity;
  if (l < 0.7) return l; // touching: the angle is meaningless
  const cos = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l;
  return cos >= Math.cos(coneDeg * Math.PI / 180) ? l : Infinity;
}

export function eachInCone(g, p, d, range, cone, fn) {
  const eye = eyeOf(p);
  g.eachActor((a) => {
    if (a === p || !isAlive(a) || isBurrowed(a)) return;
    const l = inCone(eye, d, a.pos, a.pos[1], a.pos[1] + heightOf(a), range + specOf(a).radius + LAG_SLACK, cone);
    if (l < Infinity && !g.world.blocked(eye, centre(a))) fn(a, l);
  });
  strikeGadgets(g, p, d, range, cone);
}

/** `atk` message: primary attack, ability or kick. */
export function onAttack(g, p, m) {
  const d = dirVec(m.d);
  if (!d || !isAlive(p) || p.seat !== null) return;
  const hunter = isHunter(p), spec = specOf(p);
  if (m.k === 'special') { if (!hunter) useSpecial(g, p); return; }
  if (isBurrowed(p)) return;
  const move = m.k === 'kick' && hunter ? spec.kick : m.k === 'primary' && !hunter ? spec.atk : m.k === 'ability' && !hunter ? spec.ability : null;
  // Quick attacks may save up half a use: packets arrive bunched together.
  if (!move || !takeToken(p.fire[m.k] ??= {}, g.now, RATE_SLACK / move.cooldown, m.k === 'ability' ? 1 : 1.5)) return;
  g.emit({ t: 'atk', id: p.id, k: m.k });
  if (!hunter && g.match.phase !== 'live') return; // no shoving and slowing of hunters locked in at the shop
  if (m.k === 'kick') kick(g, p, d, move);
  else if (m.k === 'primary') bite(g, p, d, move);
  else ability(g, p, move);
}

function kick(g, p, d, k) {
  const v = [d[0] * k.force, Math.max(3.5, d[1] * k.force), d[2] * k.force];
  eachInCone(g, p, d, k.range, k.cone, (a) => {
    push(g, a, v);
    if (isFoe(g, p, a)) damage(g, a, k.dmg, { by: p, w: 'kick' }); // a mate only flies away
  });
  for (const c of g.carcasses.values()) {
    if (c.where === 'ground' && inCone(eyeOf(p), d, c.pos, c.pos[1], eyeOf(p)[1], k.range + LAG_SLACK, k.cone) < Infinity) {
      kickCarcass(g, c, [d[0] * k.force * 0.75, 6.5 + Math.max(0, d[1]) * 4, d[2] * k.force * 0.75], p);
    }
  }
}

function bite(g, p, d, atk) {
  eachInCone(g, p, d, atk.range, atk.cone, (a) => {
    if (!isFoe(g, p, a)) return;
    push(g, a, [d[0] * atk.force, 2 + atk.force * 0.2, d[2] * atk.force]);
    damage(g, a, atk.dmg, { by: p, w: p.species, p: centre(a) });
  });
  const eye = eyeOf(p), t = closestOnTruck(g.truck, eye);
  if (inCone(eye, d, t, t[1], t[1], atk.range + LAG_SLACK, atk.cone + 15) < Infinity) {
    const f = atk.truckDmg ? 6 : 1;
    damageTruck(g, atk.truckDmg ?? atk.dmg * TRUCK_BITE, p, [d[0] * f, f * 0.4, d[2] * f]);
  }
}

function ability(g, p, ab) {
  if (ab.type === 'poop') launchPoop(g, p);
  else if (ab.type === 'roar') {
    g.emit({ t: 'roar', id: p.id });
    for (const h of g.players.values()) {
      if (isFoe(g, p, h) && isAlive(h) && dist(h.pos, p.pos) <= ab.radius) slow(g, h, ab.time, ab.slow);
    }
  } else if (ABILITY_WINDOW[ab.type]) p.moveHit = { type: ab.type, until: g.now + ABILITY_WINDOW[ab.type] * 1000, ids: new Set() };
}

/** `atkhit` message: a pounce or charge touched someone. Each target counts once per use. */
export function onAttackHit(g, p, m) {
  const h = p.moveHit;
  if (!h || !isAlive(p) || isHunter(p) || m.k !== h.type || g.now > h.until || h.ids.has(m.id)) return;
  const { ability: second, special } = ANIMALS[p.species], ab = second.type === h.type ? second : special;
  if (ab.type !== h.type) return;
  const reach = ab.range + 3; // both sides move fast and the attacker sees the past
  const target = m.id === 'truck' ? closestOnTruck(g.truck, p.pos) : g.actor(m.id)?.pos;
  if (!target || dist(target, p.pos) > reach) return;
  h.ids.add(m.id);
  const speed = Math.hypot(p.vel[0], p.vel[2]);
  const f = ab.force ?? 6;
  const dir = speed > 1 ? [p.vel[0] / speed, p.vel[2] / speed] : [-Math.sin(p.yaw), -Math.cos(p.yaw)];
  const v = [dir[0] * f, 3 + f * 0.25, dir[1] * f];
  if (m.id === 'truck') { damageTruck(g, (ab.truckDmg ?? ab.dmg * TRUCK_BITE) * (ab.type === 'charge' ? ramGuard(g.truck) : 1), p, v); return; }
  const a = g.actor(m.id);
  if (!a || !isAlive(a) || !isFoe(g, p, a)) return;
  push(g, a, v);
  damage(g, a, ab.dmg, { by: p, w: ab.type === 'dive' ? 'dive' : p.species, p: centre(a) });
}

/** Area damage with distance falloff; cover takes most of it. */
export function explode(g, id, p, { radius, dmg, by, w }) {
  g.emit({ t: 'boom', id, p: rv(p), r: radius, w });
  hearNoise(g, { pos: p }, 35);
  const from = [p[0], p[1] + 0.25, p[2]];
  const power = dmg * (by ? dmgBonus(by) : 1);
  g.eachActor((a) => {
    if (!inPlay(a)) return;
    const c = centre(a), d = Math.max(0, dist(c, p) - specOf(a).radius);
    if (d > radius) return;
    const k = (1 - 0.75 * (d / radius)) * (g.world.blocked(from, c) ? 0.25 : 1);
    const l = dist(c, p) || 1, f = 13 * k;
    if (!isBurrowed(a)) push(g, a, [(c[0] - p[0]) / l * f, 3 + 5 * k, (c[2] - p[2]) / l * f]);
    damage(g, a, power * k, { by, w, p: c, blast: true });
  });
  for (const c of g.carcasses.values()) {
    const d = dist(c.pos, p);
    if (c.where !== 'ground' || d > radius) continue;
    const k = 1 - 0.6 * (d / radius), l = d || 1;
    kickCarcass(g, c, [(c.pos[0] - p[0]) / l * 11 * k, 9 * k, (c.pos[2] - p[2]) / l * 11 * k], by);
  }
  blastGadgets(g, p, radius, by);
  const t = closestOnTruck(g.truck, p), d = dist(t, p);
  if (d <= radius) {
    const k = (1 - 0.75 * (d / radius)) * (by && isHunter(by) ? 0.5 : 1);
    const c = g.truck.pos, l = Math.hypot(c[0] - p[0], c[2] - p[2]) || 1;
    damageTruck(g, power * k, by, [(c[0] - p[0]) / l * 7 * k, 4 * k, (c[2] - p[2]) / l * 7 * k]);
  }
}

/** Slow healing out of combat, hunters only. */
export function regenerate(g) {
  for (const p of g.players.values()) {
    if (isHunter(p) && isAlive(p) && p.hp < p.maxHp && g.now - p.hurtAt > HUNTER.regenDelay * 1000) {
      p.hp = Math.min(p.maxHp, p.hp + HUNTER.regen * g.dt);
    }
  }
}

/** A hunter hits the ground bleeding. */
export function knockDown(g, p, by, w) {
  leaveSeat(g, p);
  p.st = 'down';
  p.hp = 0;
  p.downUntil = g.now + HUNTER.bleedTime * 1000;
  p.downedBy = { by: by?.id ?? null, byName: by ? nameOf(by) : undefined, w };
  g.dirtyR = true;
  g.emit({ t: 'down', id: p.id, by: by?.id ?? null, w });
}
