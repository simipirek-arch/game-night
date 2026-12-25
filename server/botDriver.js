// A bot at the wheel. It drives the same simulated truck as a person's client and reports it with the same `tr` message.
// Simple on purpose: near the game it stops, everybody gets out and hunts on foot; a loaded bed goes to the shop.
import { HUNTER, TRUCK } from '../shared/defs.js';
import { createTruckState, setTruckPose, stepTruck } from '../client/game/truck.js';
import { angleDiff, clamp } from '../client/game/math.js';
import { dist2d, isAlive, isBurrowed, isFoe, isHunter } from './actors.js';
import { nextPoint, routeTo, stopWay, truckNavOf } from './nav.js';

const FAR = 48, NEAR = 24;       // metres to the game: worth driving, near enough to walk
const FETCH = 34;                // metres a bot walks to an empty truck
const CROWD = 12;                // a person this near to the truck may want to drive it
const FULL = 3;                  // pieces on the bed that are worth a trip to the shop
const WAIT = 3500;               // ms a driver waits for his friends
const CRUISE = 14, CORNER = 6, CRUISE_FAR = 18;   // m/s
const NO_DRIVE = 25000;          // ms on foot after getting stuck
const quiet = () => {};

const speedOf = (t) => Math.hypot(t.vel[0], t.vel[2]);
const load = (g) => { let n = 0; for (const c of g.carcasses.values()) if (c.where === 'bed') n++; return n; };
const shopPos = (g) => [g.map.shop.x, 0, g.map.shop.z];

/** The nearest living enemy, seen from the truck. */
function game(g, p) {
  let best = null, d = Infinity;
  g.eachActor((a) => {
    if (!isFoe(g, p, a) || !isAlive(a) || isBurrowed(a)) return;
    const l = dist2d(a.pos, g.truck.pos);
    if (l < d) { d = l; best = a; }
  });
  return best && { a: best, d };
}
/** Where the truck should go now, or null. */
function errand(g, p) {
  const n = load(g), prey = game(g, p), late = n > 0 && g.match.endsAt - g.now < 35000;
  if (n && dist2d(g.truck.pos, shopPos(g)) > g.map.shop.r - 2 && (n >= FULL || late || !prey || prey.d > FAR)) return { to: shopPos(g), stop: g.map.shop.r - 4, sell: true };
  if (g.zone && prey?.d > NEAR) { // the hunt has moved on: there first
    const out = Math.hypot(g.truck.pos[0] - g.zone.x, g.truck.pos[2] - g.zone.z) - g.zone.r;
    if (out > 25) return { to: [g.zone.x, 0, g.zone.z], stop: g.zone.r * 0.7, sell: false };
  }
  return prey && prey.d > NEAR ? { to: prey.a.pos, stop: NEAR, sell: false } : null;
}

/** A hunter on foot who has nothing better to do: may he take the wheel? Then he walks to the truck and gets in. */
export function fetchTruck(g, p, b) {
  const t = g.truck, d = dist2d(t.pos, p.pos);
  if (t.flipped || t.seats[0] !== null || g.now < t.holdUntil || g.now < (b.noDrive ?? 0) || d > (g.zone && Math.hypot(p.pos[0] - g.zone.x, p.pos[2] - g.zone.z) > g.zone.r + 25 ? FETCH * 2.5 : FETCH) || speedOf(t) > 2) return false;
  if (p.carry !== null ? d > dist2d(p.pos, shopPos(g)) - 12 : !errand(g, p) || (game(g, p)?.d ?? 0) < FAR && load(g) < FULL) return false;
  for (const q of g.players.values()) {
    if (q === p || !isHunter(q) || isFoe(g, p, q) || !isAlive(q)) continue;
    if (!q.bot && q.seat === null && dist2d(q.pos, t.pos) < CROWD) return false;
    if (q.brain?.job === 'fetch') return false;
  }
  b.job = 'fetch';
  if (d < TRUCK.enterRange) { g.message(p, { t: 'act', a: 'enter', seat: 0 }); b.wheel = null; } else routeTo(g, p, t.pos[0], t.pos[2]);
  return true;
}

/** Three times a second: goal and way of the driver. */
export function thinkDriver(g, p, b) {
  const t = g.truck, w = b.wheel ??= { since: g.now, sim: createTruckState(), still: 0, held: 0, back: 0, tries: 0 };
  b.job = 'drive';
  const goal = t.flipped ? null : errand(g, p);
  if (!goal || w.tries > 3) {
    if (w.tries > 3) b.noDrive = g.now + NO_DRIVE;
    w.goal = null;
    if (speedOf(t) < 1.5) { stopWay(t); g.message(p, { t: 'act', a: 'exit' }); b.wheel = null; }
    return;
  }
  w.goal = goal;
  const mates = [...g.players.values()].some((q) => q !== p && isHunter(q) && !isFoe(g, p, q) && isAlive(q) && q.seat === null && dist2d(q.pos, t.pos) < 20);
  w.wait = mates && t.seats.includes(null) && g.now - w.since < WAIT;
  routeTo(g, t, goal.to[0], goal.to[2], truckNavOf(g.world));
}

/** Every tick. */
export function actDriver(g, p, b) {
  const t = g.truck, w = b.wheel;
  if (!w || t.owner !== p.id || t.flipped) return;
  const { sim } = w, input = { throttle: 0, steer: 0, handbrake: true };
  // The server may have moved or hit the truck since the last tick.
  if (!w.ready || dist2d(sim.p, t.pos) > 0.5) { setTruckPose(sim, { ...t, p: t.pos }, t.vel); w.ready = true; }
  sim.v = [...t.vel];
  const to = w.goal && !w.wait ? nextPoint(t, 3) : null, forward = -Math.sin(t.yaw) * t.vel[0] - Math.cos(t.yaw) * t.vel[2];
  if (to && dist2d(t.pos, w.goal.to) > w.goal.stop) {
    const turn = angleDiff(t.yaw, Math.atan2(t.pos[0] - to[0], t.pos[2] - to[1])), way = Math.hypot(to[0] - t.pos[0], to[1] - t.pos[2]);
    input.handbrake = false;
    if (g.now < w.back) { input.throttle = -1; input.steer = -Math.sign(turn) * 0.8; } else {
      const top = Math.abs(turn) > 0.5 ? CORNER : Math.min(g.zone ? CRUISE_FAR : CRUISE, CORNER + way * 0.5);
      input.steer = clamp(turn * 1.8, -1, 1);
      const held = mateAhead(g, p);
      w.held = held && Math.abs(forward) < 1 ? w.held + g.dt : 0;
      if (w.held > 2.5) { w.held = 0; w.tries++; w.back = g.now + 1500; stopWay(t); } // he does not get out of the way
      input.throttle = held ? (forward > 1 ? -1 : 0) : forward < top ? 1 : forward > top + 2 ? -0.6 : 0;
      w.still = Math.abs(forward) < 0.8 && input.throttle > 0 ? w.still + g.dt : 0;
      if (w.still > 1.6) { w.still = 0; w.tries++; w.back = g.now + 1300; stopWay(t); }
    }
  }
  for (let i = 0; i < 2; i++) stepTruck(sim, input, g.dt / 2, g.world, { engine: t.up.engine, flipped: false }, quiet);
  g.message(p, { t: 'tr', p: sim.p, v: sim.v, y: sim.yaw, x: sim.pitch, r: sim.roll, st: sim.steer, b: sim.bump });
  sim.bump = 0;
  p.yaw = t.yaw; p.pitch = 0;
}

/** Nobody runs his own friends over. */
function mateAhead(g, p) {
  const t = g.truck, fx = -Math.sin(t.yaw), fz = -Math.cos(t.yaw), reach = 5 + speedOf(t) * 0.7;
  for (const q of g.players.values()) {
    if (q === p || q.seat !== null || !isHunter(q) || isFoe(g, p, q) || !(q.st === 'alive' || q.st === 'down')) continue;
    const x = q.pos[0] - t.pos[0], z = q.pos[2] - t.pos[2], along = x * fx + z * fz;
    if (along > 0 && along < reach && Math.abs(x * fz - z * fx) < TRUCK.width / 2 + HUNTER.radius + 0.3) return true;
  }
  return false;
}
