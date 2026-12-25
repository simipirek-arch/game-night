// Dead animals as simple bouncing bodies: caught by the truck bed, carried, thrown, sold or eaten.
import { ANIMALS, TRUCK } from '../shared/defs.js';
import { r2, rv } from './protocol.js';
import { dist, dist2d, isAlive, isHunter } from './actors.js';
import { shareAt } from './zones.js';
import { closestOnTruck, toLocal, toWorld } from './truck.js';

const BODY = { radius: 0.3, height: 0.5, step: 0.15 };
const GRAVITY = 20;
const MAX_CARCASSES = 40;
const PICKUP_RANGE = 3.2;
const STEAL_RANGE = 3.2;

export function spawnCarcass(g, actor) {
  if (g.carcasses.size >= MAX_CARCASSES) {
    const old = [...g.carcasses.values()].find((c) => c.where === 'ground');
    if (old) g.carcasses.delete(old.id);
  }
  const c = {
    id: g.nextCarcass++, s: actor.species, where: 'ground', slot: null, by: null,
    pos: [actor.pos[0], actor.pos[1] + 0.3, actor.pos[2]],
    vel: [actor.vel[0] * 0.4, 3, actor.vel[2] * 0.4], ry: actor.yaw,
    wild: actor.wild === true, gold: actor.gold === true, boss: actor.boss === true, name: actor.name, asleep: false, moved: true, noCatchUntil: 0, touchedBy: null, share: shareAt(g, actor.pos), // what it is worth: half when it died outside of the zone
  };
  g.carcasses.set(c.id, c);
  g.dirtyC = true;
  return c;
}

export const kickCarcass = (g, c, v, by) => {
  for (let i = 0; i < 3; i++) c.vel[i] += v[i];
  c.asleep = false;
  if (by && isHunter(by)) c.touchedBy = by.id;
};

function bedCount(g) {
  const used = new Set();
  for (const c of g.carcasses.values()) if (c.where === 'bed') used.add(c.slot);
  return used;
}
function freeSlot(g) {
  const used = bedCount(g);
  for (let i = 0; i < TRUCK.bed.slots; i++) if (!used.has(i)) return i;
  return -1;
}
function toBed(g, c) {
  const slot = freeSlot(g);
  if (slot < 0 || g.truck.flipped) return false;
  Object.assign(c, { where: 'bed', slot, by: null, asleep: false });
  g.dirtyC = true;
  return true;
}
/** Cargo that is on the truck from the start. */
export function putInBed(g, species) {
  const [x, y, z] = g.truck.pos, c = spawnCarcass(g, { pos: [x, y, z], vel: [0, 0, 0], yaw: 0, species, wild: true });
  if (toBed(g, c)) return c;
  g.carcasses.delete(c.id);
  return null;
}
function toGround(g, c, pos, vel) {
  Object.assign(c, { where: 'ground', slot: null, by: null, pos, vel, asleep: false, moved: true });
  g.dirtyC = true;
}

/** Throw up to n carcasses out of the bed. */
export function ejectFromBed(g, n, strength) {
  for (const c of g.carcasses.values()) {
    if (n <= 0) return;
    if (c.where !== 'bed') continue;
    n--;
    const v = g.truck.vel, a = g.random() * Math.PI * 2;
    toGround(g, c, toWorld(g.truck, [0, 1.6, 1.4]), [v[0] * 0.7 + Math.cos(a) * 3, Math.min(8, strength * 0.6), v[2] * 0.7 + Math.sin(a) * 3]);
    c.noCatchUntil = g.now + 1500;
    g.emit({ t: 'eject', id: c.id });
  }
}

function carry(g, p, c) {
  Object.assign(c, { where: 'carried', slot: null, by: p.id });
  if (isHunter(p)) c.touchedBy = p.id;
  p.carry = c.id;
  p.carrySince = g.now;
  g.dirtyC = g.dirtyR = true;
}
const canCarry = (p) => isAlive(p) && p.carry === null && p.seat === null && (isHunter(p) || ANIMALS[p.species].carry);

export function pickup(g, p, id) {
  const c = g.carcasses.get(id);
  if (c?.where === 'ground' && canCarry(p) && dist(c.pos, p.pos) <= PICKUP_RANGE) carry(g, p, c);
}
/** Take a carcass out of the bed: a wolf steals it, a hunter just unloads it. */
export function steal(g, p, id) {
  const c = g.carcasses.get(id);
  if (c?.where !== 'bed' || !canCarry(p) || dist(closestOnTruck(g.truck, p.pos), p.pos) > STEAL_RANGE) return;
  carry(g, p, c);
  if (!isHunter(p)) g.emit({ t: 'stolen', by: p.id });
}

function release(g, p) {
  const c = g.carcasses.get(p.carry);
  p.carry = null;
  g.dirtyR = true;
  stopEating(g, p);
  return c;
}
/** Hides the progress bar. Also needed when the round ends in the middle of a meal. */
export function stopEating(g, p) {
  if (!p.eating) return;
  p.eating = false;
  g.emit({ t: 'hold', id: p.id, k: 'eat', pct: 0, target: null });
}
export function dropCarried(g, p) {
  if (p.carry === null) return;
  const c = release(g, p);
  if (c) toGround(g, c, [p.pos[0], p.pos[1] + 0.5, p.pos[2]], [p.vel[0] * 0.5, 1, p.vel[2] * 0.5]);
}
export function throwCarried(g, p, d) {
  if (p.carry === null) return;
  const c = release(g, p);
  if (c) toGround(g, c, [p.pos[0], p.pos[1] + 1.4, p.pos[2]], [d[0] * 10 + p.vel[0] * 0.6, d[1] * 10 + 2.5, d[2] * 10 + p.vel[2] * 0.6]);
}
/** Entering the truck with a carcass: load it, or drop it when the bed is full. */
export function stowCarried(g, p) {
  const c = g.carcasses.get(p.carry);
  if (c && toBed(g, c)) release(g, p); else dropCarried(g, p);
}

const inBedBox = (l) => {
  const { min, max } = TRUCK.bed;
  return l[0] > min[0] && l[0] < max[0] && l[1] > min[1] && l[1] < max[1] && l[2] > min[2] && l[2] < max[2];
};

export function stepCarcasses(g) {
  const live = g.match.phase === 'live';
  const shop = g.map.shop, shopPos = [shop.x, 0, shop.z];
  const bedInZone = dist2d(toWorld(g.truck, [0, 1, 1.4]), shopPos) <= shop.r;
  for (const c of g.carcasses.values()) {
    let zone = false, by = null;
    if (c.where === 'ground') {
      if (!c.asleep) roll(g, c);
      zone = c.where === 'ground' && dist2d(c.pos, shopPos) <= shop.r;
      by = c.touchedBy;
    } else if (c.where === 'carried') {
      const p = g.actor(c.by);
      c.pos = [p.pos[0], p.pos[1] + 1, p.pos[2]];
      zone = isHunter(p) && dist2d(c.pos, shopPos) <= shop.r;
      by = p.id;
      if (p.wild) continue; // wolves eat by their own clock
      if (live && !isHunter(p)) { eat(g, p, c); continue; }
    } else {
      c.pos = toWorld(g.truck, [0, 1, 1.4]);
      zone = bedInZone;
      by = g.truck.seats[0] ?? g.truck.owner ?? c.touchedBy;
    }
    if ((live || g.mode.rules.busyBreak && g.match.phase === 'prep') && zone) sell(g, c, by);
  }
}

function roll(g, c) {
  const { vel: v, pos } = c, dt = g.dt;
  v[1] -= GRAVITY * dt;
  const before = [v[0], v[1], v[2]];
  const res = g.world.moveCapsule(pos, v, dt, BODY);
  c.moved = true;
  c.ry += Math.hypot(v[0], v[2]) * dt * 0.6;
  if (res.wall) {
    const [nx, , nz] = res.wall, into = before[0] * nx + before[2] * nz;
    if (into < 0) { v[0] -= into * nx * 0.4; v[2] -= into * nz * 0.4; }
  }
  if (res.ground) {
    v[1] = before[1] < -4 ? -before[1] * 0.35 : 0;
    const k = Math.max(0, 1 - 5 * dt);
    v[0] *= k; v[2] *= k;
    if (v[1] === 0 && Math.hypot(v[0], v[2]) < 0.4) { v[0] = v[2] = 0; c.asleep = true; }
  }
  if (g.now > c.noCatchUntil && inBedBox(toLocal(g.truck, pos))) toBed(g, c);
}

function sell(g, c, byId) {
  let by = g.players.get(byId) ?? null;
  if (by && !isHunter(by)) by = null; // ids of players who left are used again
  if (c.where === 'carried') release(g, by);
  g.carcasses.delete(c.id);
  g.dirtyC = true;
  g.mode.onSale(g, c, by);
}

/** An animal that keeps a carcass long enough eats it. */
function eat(g, p, c) {
  const t = (g.now - p.carrySince) / 1000, need = g.mode.rules.eatTime;
  if (t < need) {
    p.eating = true;
    if (g.tick % 8 === 0) g.emit({ t: 'hold', id: p.id, k: 'eat', pct: r2(t / need), target: c.id });
    return;
  }
  release(g, p);
  g.carcasses.delete(c.id);
  g.dirtyC = true;
  g.emit({ t: 'eaten', by: p.id });
  g.mode.onEaten(g, p, c);
}

export const carcassList = (g) => [...g.carcasses.values()].map((c) => {
  const o = { id: c.id, s: c.s, where: c.where, p: rv(c.pos), wild: c.wild };
  if (c.where === 'bed') o.slot = c.slot;
  if (c.where === 'carried') o.by = c.by;
  if (!c.wild) o.name = c.name;
  if (c.gold) o.gold = true;
  if (c.boss) o.boss = true;
  return o;
});

/** A wild animal finishes what it carries. */
export function devour(g, w) {
  const c = release(g, w);
  if (!c) return;
  g.carcasses.delete(c.id);
  g.dirtyC = true;
  g.emit({ t: 'eaten', by: w.id });
}
