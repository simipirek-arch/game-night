// The truck: seats, damage, flipping, running over. The owner's client simulates the driving;
// without an owner the server lets it roll to a stop.
import { TRUCK, UPGRADES, freshTruckUp } from '../shared/defs.js';
import { num, vec, r2, rv } from './protocol.js';
import { dist, inPlay, isBurrowed, isHunter, specOf } from './actors.js';
import { ejectFromBed, dropCarried, stowCarried } from './carcasses.js';
import { damage, push } from './combat.js';
import { ramGadgets } from './gadgets.js';

const OWNER_TIMEOUT = 1000; // ms without `tr` before the server takes over
const RUNOVER_COOLDOWN = 700;
const STALE_REPEATS = 3;    // identical positions in a row: the driver's tab sleeps and repeats its last message
const STUCK_TIME = 3000;    // ms without moving before the truck may be pulled out
const LOST_TIME = 4000;     // ms inside a wall or under the ground before the server pulls it out by itself
const HANDOVER = 500;       // ms without an owner after a teleport, so that the driver's client takes the new position
const NITRO_EARLY = 400;    // ms a use may come before it is recharged: packets travel unevenly
const ROADS = new Set(['asphalt', 'dirt']);

export function createTruck(map, world) {
  const t = { up: freshTruckUp(), seats: [null, null, null, null] };
  resetTruck(t, map, world);
  return t;
}

export function resetTruck(t, map, world) {
  const { x, z, yaw } = map.truck;
  Object.assign(t, {
    pos: [x, world.groundAt(x, z), z], vel: [0, 0, 0], yaw, pitch: 0, roll: 0, steer: 0,
    owner: null, ownerAt: 0, holdUntil: 0, repeats: 0, anchor: null, movedAt: 0, nitroReady: 0, flipped: false, maxHp: maxHp(t), hp: maxHp(t), hitAt: new Map(),
  });
  t.seats.fill(null);
  updateMatrix(t);
}

const maxHp = (t) => Math.round(TRUCK.hp * (1 + UPGRADES.armor.step * t.up.armor));

export function refreshMaxHp(t) {
  const before = t.maxHp;
  t.maxHp = maxHp(t);
  t.hp += t.maxHp - before;
}

/** Rotation matrix for three.js Euler order YXZ. */
function updateMatrix(t) {
  const a = Math.cos(t.pitch), b = Math.sin(t.pitch), c = Math.cos(t.yaw), d = Math.sin(t.yaw), e = Math.cos(t.roll), f = Math.sin(t.roll);
  t.m = [
    c * e + d * f * b, d * e * b - c * f, a * d,
    a * f, a * e, -b,
    c * f * b - d * e, d * f + c * e * b, a * c,
  ];
}
export function toWorld(t, l) {
  const m = t.m;
  return [
    t.pos[0] + m[0] * l[0] + m[1] * l[1] + m[2] * l[2],
    t.pos[1] + m[3] * l[0] + m[4] * l[1] + m[5] * l[2],
    t.pos[2] + m[6] * l[0] + m[7] * l[1] + m[8] * l[2],
  ];
}
export function toLocal(t, p) {
  const m = t.m, x = p[0] - t.pos[0], y = p[1] - t.pos[1], z = p[2] - t.pos[2];
  return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];
}
/** Closest point of the truck body to p, in world space. */
export function closestOnTruck(t, p) {
  const l = toLocal(t, p);
  const c = (v, h) => Math.max(-h, Math.min(h, v));
  return toWorld(t, [c(l[0], TRUCK.width / 2), Math.max(0.3, Math.min(TRUCK.height, l[1])), c(l[2], TRUCK.length / 2)]);
}
/** Does the segment from p along unit d for len touch the truck body? Returns the distance or Infinity. */
export function rayTruck(t, p, d, len) {
  const steps = Math.max(1, Math.ceil(len / 0.3));
  for (let i = 0; i <= steps; i++) {
    const s = (len * i) / steps;
    const l = toLocal(t, [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s]);
    if (Math.abs(l[0]) < TRUCK.width / 2 && Math.abs(l[2]) < TRUCK.length / 2 && l[1] > 0.3 && l[1] < 1.3) return s;
  }
  return Infinity;
}

export const seatPos = (t, i) => toWorld(t, TRUCK.seats[i].pos);

/** `tr` message from the owner. */
export function onTruckState(g, p, m) {
  const t = g.truck;
  if (t.owner !== p.id || t.flipped) return;
  const pos = vec(m.p, 500), vel = vec(m.v, 80);
  const yaw = num(m.y, -1e4, 1e4), pitch = num(m.x, -7, 7), roll = num(m.r, -7, 7);
  if (!pos || !vel || yaw !== yaw || pitch !== pitch || roll !== roll) return;
  const half = g.map.half;
  pos[0] = num(pos[0], -half, half); pos[2] = num(pos[2], -half, half);
  t.repeats = dist(pos, t.pos) < 0.005 ? t.repeats + 1 : 0;
  if (t.repeats >= STALE_REPEATS) vel.fill(0); // otherwise a frozen truck would run people over
  t.pos = pos; t.vel = vel; t.yaw = yaw; t.pitch = pitch; t.roll = roll;
  t.steer = num(m.st, -2, 2) || 0;
  t.ownerAt = g.now;
  updateMatrix(t);
  const bump = Math.abs(num(m.b, -100, 100)) || 0;
  if (bump > TRUCK.bumpEject && !t.up.rails) ejectFromBed(g, 1 + Math.floor((bump - TRUCK.bumpEject) / 4), bump);
}

/** `nitro` message: the driver's client does the driving, the others are told to draw the flames. */
export function onNitro(g, p) {
  const t = g.truck, { time, recharge } = UPGRADES.nitro;
  if (!t.up.nitro || p.seat !== 0 || t.flipped || g.match.phase !== 'live' || g.now < t.nitroReady - NITRO_EARLY) return;
  t.nitroReady = g.now + (time + recharge) * 1000;
  g.emit({ t: 'nitro', by: p.id });
}
/** Factor of the damage from a charging animal: spikes on the bumper keep half of it away. */
export const ramGuard = (t) => (t.up.spikes ? 1 - UPGRADES.spikes.guard : 1);

/** In prep people may take their seats, but nobody drives off. */
const mayDrive = (g) => (g.match.phase !== 'prep' || g.mode.rules.busyBreak === true) && g.now >= g.truck.holdUntil;

export function enterTruck(g, p, seat) {
  const t = g.truck;
  if (t.flipped || !isHunter(p) || dist(p.pos, t.pos) > TRUCK.enterRange + 1.5) return;
  let i = Number.isInteger(seat) && seat >= 0 && seat < 4 ? seat : 0;
  if (p.seat === i) return; // F pressed twice before the news came back: he would slide over to another seat
  const sitting = g.players.get(t.seats[i]);
  if (i === 0 && sitting?.bot && !p.bot) { // a person who wants to drive gets the wheel
    const free = t.seats.indexOf(null);
    if (free > 0) { t.seats[free] = sitting.id; sitting.seat = free; t.seats[0] = null; } else exitTruck(g, sitting);
    t.owner = null;
  }
  if (t.seats[i] !== null) i = t.seats.indexOf(null);
  if (i < 0) return;
  if (p.seat !== null) t.seats[p.seat] = null;
  if (p.carry !== null) stowCarried(g, p);
  p.seat = i;
  t.seats[i] = p.id;
  if (i === 0 && mayDrive(g)) { t.owner = p.id; t.ownerAt = g.now; }
  g.dirtyR = true;
}

/** Free the seat without moving the player. */
export function leaveSeat(g, p) {
  if (p.seat === null) return;
  g.truck.seats[p.seat] = null;
  p.seat = null;
  p.exitAt = g.now;
  g.dirtyR = true;
}

/** Leave the truck and stand beside it. */
export function exitTruck(g, p) {
  if (p.seat === null) return;
  const t = g.truck, side = TRUCK.seats[p.seat].pos[0] < 0 ? -1 : 1;
  const r = specOf(p).radius;
  leaveSeat(g, p);
  let best = [t.pos[0], t.pos[1] + TRUCK.height, t.pos[2]]; // on the roof when both sides are walled off
  for (const l of [[side * 1.75, 0.6, 0], [-side * 1.75, 0.6, 0], [0, 0.6, 3.3], [0, 0.6, -3.3]]) {
    const q = toWorld(t, l);
    const [dx, dz] = g.world.collideCircle(q[0], q[2], r, q[1] + 0.3, q[1] + 1.6);
    if (Math.hypot(dx, dz) > 0.5 || g.world.blocked([t.pos[0], t.pos[1] + 1.3, t.pos[2]], [q[0] + dx, q[1] + 0.7, q[2] + dz])) continue;
    best = [q[0] + dx, g.world.groundAt(q[0] + dx, q[2] + dz, q[1] + 0.8), q[2] + dz];
    break;
  }
  g.place(p, best, p.yaw);
}

export function damageTruck(g, amt, by, impulse) {
  const t = g.truck;
  if (t.flipped || g.match.phase !== 'live' || !(amt > 0)) return;
  t.hp = Math.max(0, t.hp - amt);
  g.dirtyR = true;
  g.emit({ t: 'truckhit', v: rv(impulse), amt: Math.round(amt), by: by?.id ?? null });
  if (t.owner === null || g.players.get(t.owner)?.bot) for (let i = 0; i < 3; i++) t.vel[i] += impulse[i];
  if (t.hp > 0) return;
  t.flipped = true;
  t.owner = null;
  t.pitch = t.roll = 0; // the `flipped` flag alone tells clients to draw it on its roof
  updateMatrix(t);
  for (const id of t.seats.slice()) {
    const p = id !== null && g.players.get(id);
    if (!p) continue;
    exitTruck(g, p);
    push(g, p, [impulse[0] * 0.5, 5, impulse[2] * 0.5]);
  }
  ejectFromBed(g, TRUCK.bed.slots, 9);
  g.emit({ t: 'flip', by: by?.id ?? null });
  if (by) g.mode.onFlip(g, by);
}

export function rightTruck(g) {
  const t = g.truck;
  t.flipped = false;
  t.hp = Math.round(t.maxHp * TRUCK.rightHp);
  t.vel = [0, 0, 0];
  g.dirtyR = true;
  g.emit({ t: 'righted' });
}

export function stepTruck(g) {
  const t = g.truck, dt = g.dt;
  const silent = g.now - t.ownerAt > OWNER_TIMEOUT, stopped = Math.hypot(t.vel[0], t.vel[1], t.vel[2]) < 0.3;
  if (t.owner !== null && t.owner !== t.seats[0] && (silent || stopped)) { t.owner = null; g.dirtyR = true; }
  if (t.owner === null && t.seats[0] !== null && mayDrive(g)) { t.owner = t.seats[0]; t.ownerAt = g.now; g.dirtyR = true; }
  else if (t.owner === null || silent) coast(g, t, dt); // a silent driver keeps the wheel, but the truck rolls out
  watchTruck(g, t);
  runOver(g, t);
}

/** Keeps the time since the truck last got anywhere and rescues it from places it cannot leave. */
function watchTruck(g, t) {
  if (!t.anchor || dist(t.pos, t.anchor) > 1.5) { t.anchor = [...t.pos]; t.movedAt = g.now; return; }
  if (g.tick % 10 || g.now - t.movedAt < LOST_TIME) return;
  const [x, y, z] = t.pos;
  const [dx, dz] = g.world.collideCircle(x, z, 0.6, y + 0.7, y + 1.5);
  if (Math.hypot(dx, dz) > 0.3 || y < g.map.heightAt(x, z) - 1) moveToOpenSpot(g);
}
export const canUnstick = (g) => !g.truck.flipped && g.match.phase === 'live' && g.now - g.truck.movedAt >= STUCK_TIME;

/** Is there room for the truck at (x, z) under the open sky, on fairly level dry ground? */
export function isOpenSpot(g, x, z) {
  const { half, heightAt, waterLevel } = g.map, y = heightAt(x, z);
  if (Math.abs(x) > half - 5 || Math.abs(z) > half - 5 || (waterLevel !== null && y < waterLevel)) return false;
  for (const [dx, dz] of [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) {
    if (Math.abs(g.world.groundAt(x + dx, z + dz) - y) > 0.5) return false;
  }
  if (g.world.collideCircle(x, z, 3, y + 0.5, y + TRUCK.height)[2]) return false;
  let free = true;
  g.eachActor((a) => { if (inPlay(a) && a.seat == null && dist(a.pos, [x, y, z]) < 3) free = false; });
  return free;
}

/** Puts the truck with its crew and cargo on the nearest road, or on any open ground, or back at its spawn. */
export function moveToOpenSpot(g) {
  const t = g.truck, [x0, , z0] = t.pos, { groundType, truck: home } = g.map;
  let spot = null, any = null;
  for (let r = 4; r <= 48 && !spot; r += 4) {
    for (let i = 0; i < 16 && !spot; i++) {
      const a = i / 16 * Math.PI * 2, x = x0 + Math.cos(a) * r, z = z0 + Math.sin(a) * r, road = ROADS.has(groundType(x, z));
      if ((road || !any) && isOpenSpot(g, x, z)) { if (road) spot = [x, z]; else any = [x, z]; }
    }
  }
  const [x, z] = spot ?? any ?? [home.x, home.z];
  if (!spot && !any) t.yaw = home.yaw;
  Object.assign(t, { pos: [x, g.world.groundAt(x, z), z], vel: [0, 0, 0], pitch: 0, roll: 0, steer: 0, owner: null, holdUntil: g.now + HANDOVER, repeats: 0, anchor: null });
  updateMatrix(t);
  g.dirtyR = true;
  g.emit({ t: 'righted' });
}

/** Moves the empty truck somewhere, standing on its wheels. */
export function placeTruck(g, x, z, yaw = g.truck.yaw) {
  const t = g.truck;
  t.yaw = yaw;
  for (const id of t.seats) if (id !== null && g.players.has(id)) exitTruck(g, g.players.get(id));
  Object.assign(t, { pos: [x, g.world.groundAt(x, z), z], vel: [0, 0, 0], pitch: 0, roll: 0, steer: 0, owner: null, holdUntil: g.now + HANDOVER, repeats: 0, anchor: null, flipped: false, hp: t.maxHp });
  updateMatrix(t);
  g.dirtyR = true;
}

function coast(g, t, dt) {
  const floor = g.world.groundAt(t.pos[0], t.pos[2], t.pos[1] + 0.6);
  const speed = Math.hypot(t.vel[0], t.vel[2]);
  if (speed < 0.05 && t.vel[1] === 0 && t.pos[1] - floor < 0.02) return;
  if (t.pos[1] <= floor + 0.02) {
    const k = Math.max(0, speed - 9 * dt) / (speed || 1);
    t.vel[0] *= k; t.vel[2] *= k;
  }
  t.vel[1] -= TRUCK.gravity * dt;
  const steps = Math.ceil(speed * dt / 0.5) || 1;
  for (let i = 0; i < steps; i++) {
    const x = t.pos[0] + t.vel[0] * dt / steps, z = t.pos[2] + t.vel[2] * dt / steps;
    const [dx, dz, hit] = g.world.collideCircle(x, z, 1.2, t.pos[1] + 0.6, t.pos[1] + TRUCK.height);
    t.pos[0] = x + dx; t.pos[2] = z + dz;
    if (hit) { t.vel[0] *= 0.3; t.vel[2] *= 0.3; }
  }
  const y = g.world.groundAt(t.pos[0], t.pos[2], t.pos[1] + 0.6);
  t.pos[1] += t.vel[1] * dt;
  if (t.pos[1] <= y) { t.pos[1] = y; t.vel[1] = 0; }
}

/** Hurt whoever is in front of the moving truck. People riding in it are seated and skipped. */
function runOver(g, t) {
  const speed = Math.hypot(t.vel[0], t.vel[2]);
  if (speed <= TRUCK.runoverSpeed || t.flipped || g.match.phase !== 'live') return;
  const driver = g.players.get(t.seats[0] ?? t.owner) ?? null, sharp = 1 + UPGRADES.spikes.step * t.up.spikes;
  ramGadgets(g, driver);
  g.eachActor((a) => {
    if (!inPlay(a) || a.seat != null || isBurrowed(a) || g.now - (a.exitAt ?? -1e9) < 1200) return;
    const l = toLocal(t, a.pos), r = specOf(a).radius;
    if (Math.abs(l[0]) > TRUCK.width / 2 + r || Math.abs(l[2]) > TRUCK.length / 2 + r + 0.3 || l[1] > 0.7 || l[1] < -specOf(a).height) return; // higher up = standing on the bed
    const ax = a.pos[0] - t.pos[0], az = a.pos[2] - t.pos[2];
    if (ax * t.vel[0] + az * t.vel[2] <= 0 || g.now - (t.hitAt.get(a.id) ?? -1e9) < RUNOVER_COOLDOWN) return;
    t.hitAt.set(a.id, g.now);
    g.emit({ t: 'runover', id: a.id, by: driver?.id ?? null });
    push(g, a, [t.vel[0] * 0.9, 5, t.vel[2] * 0.9]);
    damage(g, a, (speed - TRUCK.runoverSpeed) * TRUCK.runoverDmg * sharp, { by: driver, w: 'truck' });
  });
}

/** Player left the game: free the seat, drop the cargo, hand the truck to the server. */
export function detachPlayer(g, p) {
  leaveSeat(g, p);
  dropCarried(g, p);
  if (g.truck.owner === p.id) { g.truck.owner = null; g.dirtyR = true; }
}

export const truckRow = (t) => [r2(t.pos[0]), r2(t.pos[1]), r2(t.pos[2]), r2(t.yaw), r2(t.pitch), r2(t.roll), r2(t.steer), r2(forwardSpeed(t))];
const forwardSpeed = (t) => -Math.sin(t.yaw) * t.vel[0] - Math.cos(t.yaw) * t.vel[2];
