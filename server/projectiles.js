// Thrown and launched things: grenades, dynamite, bolts, mines, remote charges and duck droppings.
import { WEAPONS, ANIMALS } from '../shared/defs.js';
import { rv } from './protocol.js';
import { dist2d, inPlay, isAlive, isBurrowed, isHunter, isCrouched, specOf } from './actors.js';
import { rayActor } from '../shared/world.js';
import { damage, dmgBonus, explode } from './combat.js';
import { damageTruck, rayTruck } from './truck.js';

const MAX_STICKY = 3;       // per kind and player
const SAFE_TIME = 0.25;     // seconds in which a projectile ignores its thrower and the truck they ride
const SUBSTEP = 1.2;        // metres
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

export function launchPoop(g, p) {
  const ab = ANIMALS.duck.ability;
  const o = [p.pos[0], p.pos[1] - 0.05, p.pos[2]], v = [p.vel[0] * 0.7, Math.min(0, p.vel[1]) - 5, p.vel[2] * 0.7];
  const pr = add(g, p, 'poop', POOP, o, v, { radius: ab.radius, dmg: ab.dmg });
  g.emit({ t: 'poop', id: pr.id, by: p.id, o: rv(o), v: rv(v) });
}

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
  g.eachActor((a) => { near ||= !isHunter(a) && isAlive(a) && dist2d(a.pos, pr.pos) < pr.cfg.trigger && Math.abs(a.pos[1] - pr.pos[1]) < 2; });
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
    if (cfg.direct) { remove(g, pr); return; }
    if (cfg.impact) { blow(g, pr); return; }
    if (cfg.sticky) {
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
    if (Math.abs(a.pos[0] - pr.pos[0]) > 5 || Math.abs(a.pos[2] - pr.pos[2]) > 5) return;
    const hit = rayActor(pr.pos, d, [a.pos[0], a.pos[1], a.pos[2], a.yaw], specOf(a), isCrouched(a));
    if (hit && hit.dist <= best) { best = hit.dist; target = a; part = hit.part; }
  });
  if (!(fresh && pr.by.seat != null)) {
    const t = rayTruck(g.truck, pr.pos, d, best);
    if (t < best) { best = t; target = 'truck'; }
  }
  if (!target) return false;
  for (let i = 0; i < 3; i++) pr.pos[i] += d[i] * best;
  if (!pr.cfg.direct) { blow(g, pr); return true; }
  const { head } = pr.blast, dmg = pr.blast.dmg * dmgBonus(pr.by);
  if (target === 'truck') damageTruck(g, dmg * 0.15, pr.by, [d[0] * 0.3, 0, d[2] * 0.3]);
  else damage(g, target, dmg * (part === 'head' ? head : 1), { by: pr.by, w: pr.w, part, p: pr.pos });
  remove(g, pr);
  return true;
}
