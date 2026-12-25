// Thrown and launched things: grenades, dynamite, bolts, mines, remote charges and duck droppings.
import { ANIMAL_WEAPONS, WEAPONS, ANIMALS } from '../shared/defs.js';
import { rv } from './protocol.js';
import { centre, dist2d, eyeOf, inPlay, isAlive, isBurrowed, isFoe, isHunter, isCrouched, specOf } from './actors.js';
import { rayActor } from '../shared/world.js';
import { damage, dmgBonus, explode, inCone, push } from './combat.js';
import { damageTruck, rayTruck } from './truck.js';
import { shield } from './arms.js';
import { root } from './effects.js';
import { gadgetAlong, hitGadget } from './gadgets.js';

const MAX_STICKY = 3;       // per kind and player
const SAFE_TIME = 0.25;     // seconds in which a projectile ignores its thrower and the truck they ride
const SUBSTEP = 1.2;        // metres
const REFLECT_SLACK = 1.5, REFLECT_SPEED = 26, REFLECT_AIM = Math.cos(25 * Math.PI / 180); // metres, m/s
const FORK = { gravity: ANIMAL_WEAPONS.pitchfork.thrown.gravity, impact: true, direct: true, stay: true, bounce: 0, fuse: 6 };
const POOP = { gravity: 18, impact: true, bounce: 0, fuse: 6 };

function add(g, p, w, cfg, o, v, blast) {
  const pr = { id: g.nextProjectile++, w, cfg, by: p, pos: o, v, age: 0, stuck: false, blast };
  g.projectiles.set(pr.id, pr);
  return pr;
}

export function launch(g, p, w, o, d) {
  const def = WEAPONS[w], cfg = def.proj;
  // Hand-thrown explosives inherit part of the thrower's speed.
  const k = def.cat === 'výbušniny' ? 0.6 : 0;
  const v = [d[0] * cfg.speed + p.vel[0] * k, d[1] * cfg.speed + p.vel[1] * k * 0.5, d[2] * cfg.speed + p.vel[2] * k];
  if (cfg.sticky) {
    const mine = [...g.projectiles.values()].filter((x) => x.w === w && x.by === p);
    if (mine.length >= MAX_STICKY) remove(g, mine[0]);
  }
  const pr = add(g, p, w, cfg, o, v, { radius: cfg.radius, dmg: def.dmg, head: def.head });
  g.emit({ t: 'proj', id: pr.id, w, o: rv(o), v: rv(v), by: p.id });
}

/** blast = {dmg, radius} of a wild duck; players have the values of the ability. */
export function launchPoop(g, p, blast = ANIMALS.duck.ability) {
  const o = [p.pos[0], p.pos[1] - 0.05, p.pos[2]], v = [p.vel[0] * 0.7, Math.min(0, p.vel[1]) - 5, p.vel[2] * 0.7];
  const pr = add(g, p, 'poop', POOP, o, v, { radius: blast.radius, dmg: blast.dmg });
  g.emit({ t: 'poop', id: pr.id, by: p.id, o: rv(o), v: rv(v) });
}

/** A thrown pitchfork: hurts hunters, sticks in walls. Owned by the arms code until it is back. */
export function launchFork(g, p, w, o, d, dmg, truckDmg) {
  const t = w.thrown, k = 0.5;
  const v = [d[0] * t.speed + p.vel[0] * k, d[1] * t.speed + 1.5, d[2] * t.speed + p.vel[2] * k];
  const pr = add(g, p, 'pitchfork', FORK, o, v, { dmg, truckDmg, head: 1 });
  g.emit({ t: 'proj', id: pr.id, w: 'pitchfork', o: rv(o), v: rv(v), by: p.id });
  return pr;
}

/** A swung bat sends flying things back where the batter looks. They are the batter's from then on. */
export function reflectNear(g, p, { d, range, cone }) {
  const eye = eyeOf(p);
  for (const pr of g.projectiles.values()) {
    if (pr.stuck || !isFoe(g, p, pr.by) || inCone(eye, d, pr.pos, pr.pos[1], pr.pos[1], range + REFLECT_SLACK, cone + 20) === Infinity) continue;
    const speed = Math.max(REFLECT_SPEED, Math.hypot(pr.v[0], pr.v[1], pr.v[2]));
    pr.v = returnTo(pr, eye, d, speed) ?? [d[0] * speed, d[1] * speed + 2, d[2] * speed];
    pr.by = p;
    pr.age = 0;
    // Whatever it was, it now goes off where it lands.
    pr.cfg = { ...pr.cfg, impact: true, sticky: false, remote: false, bounce: 0, fuse: 5 };
    g.emit({ t: 'reflect', id: pr.id, by: p.id, p: rv(pr.pos), v: rv(pr.v) });
  }
}

/** Velocity that takes a reflected thing to whoever sent it, when the batter looks about that way. */
function returnTo(pr, eye, d, speed) {
  if (!inPlay(pr.by)) return null;
  const c = centre(pr.by), look = [0, 1, 2].map((i) => c[i] - eye[i]);
  if (look[0] * d[0] + look[1] * d[1] + look[2] * d[2] < REFLECT_AIM * Math.hypot(...look)) return null;
  const v = [0, 1, 2].map((i) => c[i] - pr.pos[i]), l = Math.hypot(...v) || 1;
  return [v[0] / l * speed, v[1] / l * speed + pr.cfg.gravity * l / speed / 2, v[2] / l * speed];
}

export const removeProjectile = (g, pr) => { if (g.projectiles.has(pr.id)) remove(g, pr); };

function remove(g, pr) {
  g.projectiles.delete(pr.id);
  g.emit({ t: 'projend', id: pr.id, p: rv(pr.pos) });
}

function blow(g, pr) {
  if (!g.projectiles.delete(pr.id)) return;
  explode(g, pr.id, pr.pos, { ...pr.blast, by: pr.by, w: pr.w });
}

export function detonate(g, p) {
  if (!isAlive(p) || !isHunter(p)) return;
  for (const pr of [...g.projectiles.values()]) if (pr.cfg.remote && pr.by === p) blow(g, pr);
}

export function stepProjectiles(g) {
  for (const pr of [...g.projectiles.values()]) {
    pr.age += g.dt;
    if (pr.stuck) {
      if (pr.cfg.trigger && pr.age > pr.cfg.arm && g.match.phase === 'live' && preyNear(g, pr)) blow(g, pr);
      continue; // sticky charges stay until used or the round ends
    }
    if (pr.age >= pr.cfg.fuse && !pr.cfg.sticky) {
      if (pr.cfg.direct) remove(g, pr); else blow(g, pr);
      continue;
    }
    fly(g, pr);
  }
}

function preyNear(g, pr) {
  let near = false;
  g.eachActor((a) => { near ||= isFoe(g, pr.by, a) && isAlive(a) && dist2d(a.pos, pr.pos) < pr.cfg.trigger && Math.abs(a.pos[1] - pr.pos[1]) < 2; });
  return near;
}

function fly(g, pr) {
  const { cfg, v } = pr;
  const steps = Math.max(1, Math.ceil(Math.hypot(v[0], v[1], v[2]) * g.dt / SUBSTEP)), h = g.dt / steps;
  for (let s = 0; s < steps; s++) {
    v[1] -= cfg.gravity * h;
    const speed = Math.hypot(v[0], v[1], v[2]);
    if (speed < 1e-6) return;
    const d = [v[0] / speed, v[1] / speed, v[2] / speed];
    let len = speed * h;
    const wall = g.world.raycast(pr.pos, d, len + 0.05);
    if (wall) len = Math.max(0, wall.dist - 0.05);
    if (cfg.impact && hitSomething(g, pr, d, len)) return;
    for (let i = 0; i < 3; i++) pr.pos[i] += d[i] * len;
    if (Math.abs(pr.pos[0]) > g.map.half || Math.abs(pr.pos[2]) > g.map.half || pr.pos[1] < -40) { remove(g, pr); return; }
    if (!wall) continue;
    if (cfg.direct && !cfg.stay) { remove(g, pr); return; }
    if (cfg.impact && !cfg.stay) { blow(g, pr); return; }
    if (cfg.sticky || cfg.stay) {
      pr.stuck = true;
      g.emit({ t: 'stick', id: pr.id, p: rv(pr.pos) });
      return;
    }
    const n = wall.normal, into = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
    for (let i = 0; i < 3; i++) v[i] = (v[i] - n[i] * into) * 0.75 - n[i] * into * cfg.bounce;
  }
}

/** Impact projectiles: first actor or truck along the segment. */
function hitSomething(g, pr, d, len) {
  const fresh = pr.age < SAFE_TIME;
  let best = len, target = null, part = 'body';
  g.eachActor((a) => {
    if (!inPlay(a) || isBurrowed(a) || (a === pr.by && pr.age < 1)) return;
    if (pr.cfg.stay && !isFoe(g, pr.by, a)) return; // the pitchfork passes other animals
    if (Math.abs(a.pos[0] - pr.pos[0]) > 5 || Math.abs(a.pos[2] - pr.pos[2]) > 5) return;
    const hit = rayActor(pr.pos, d, [a.pos[0], a.pos[1], a.pos[2], a.yaw], specOf(a), isCrouched(a));
    if (hit && hit.dist <= best) { best = hit.dist; target = a; part = hit.part; }
  });
  if (!(fresh && pr.by.seat != null)) {
    const t = rayTruck(g.truck, pr.pos, d, best);
    if (t < best) { best = t; target = 'truck'; }
  }
  const thing = pr.cfg.stay ? null : gadgetAlong(g, pr.pos, d, best); // a pitchfork comes back only from where it sticks
  if (thing) {
    for (let i = 0; i < 3; i++) pr.pos[i] += d[i] * thing.dist;
    hitGadget(g, thing.x, pr.by);
    if (pr.cfg.direct) remove(g, pr); else blow(g, pr);
    return true;
  }
  if (!target) return false;
  for (let i = 0; i < 3; i++) pr.pos[i] += d[i] * best;
  if (!pr.cfg.direct) { blow(g, pr); return true; }
  const { head } = pr.blast, cover = target === 'truck' ? 1 : shield(g, target, [pr.pos[0] - d[0] * 3, 0, pr.pos[2] - d[2] * 3]);
  const dmg = cover * pr.blast.dmg * dmgBonus(pr.by);
  if (target === 'truck') damageTruck(g, pr.blast.truckDmg ?? dmg * 0.15, pr.by, [d[0] * 0.3, 0, d[2] * 0.3]);
  else {
    damage(g, target, dmg * (part === 'head' && cover === 1 ? head : 1), { by: pr.by, w: pr.w, part, p: pr.pos });
    if (cover === 1 && g.match.phase === 'live' && isHunter(pr.by) && isFoe(g, pr.by, target) && isAlive(target) && g.mode.damageScale(g, pr.by, target, pr.w, part) > 0) snare(g, pr, target);
  }
  remove(g, pr);
  return true;
}

/** What a harpoon or a net does besides the damage. */
function snare(g, pr, a) {
  if (pr.cfg.root) root(g, a, pr.cfg.root);
  if (!pr.cfg.pull || !inPlay(pr.by) || a.seat != null) return;
  const c = pr.by.pos, x = c[0] - a.pos[0], z = c[2] - a.pos[2], l = Math.hypot(x, z) || 1, k = Math.min(pr.cfg.pull, l * 1.6);
  push(g, a, [x / l * k, 4.5, z / l * k]);
  g.emit({ t: 'pull', id: a.id, by: pr.by.id });
}
