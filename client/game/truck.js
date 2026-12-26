// Arcade truck driving, its collision body for people on foot, and pose helpers. Pure code, tested in Node.
import { F, ROAD_SPEED, TRUCK as T, UPGRADES } from '../../shared/defs.js';
import { approach, clamp, damp, lerp, rotateByPose, unrotateByPose } from './math.js';

const HALF_TRACK = T.width * 0.42, HALF_BASE = T.wheelBase / 2;
const CLIMB = 0.62;                      // obstacles lower than this are driven over
const DRIFT_GRIP = 0.85, DRIFT_FADE = 1.6; // sideways grip while drifting; how fast it comes back after the handbrake
const BODY_Z = [-1.65, 0, 1.65], BODY_R = 1.0;
const BUMP_MIN = 3;                      // softer landings are not reported
// Solid parts in local space: [z0, z1, top]. Front is -Z.
const PARTS = [[-T.length / 2, -1.35, 1.1], [-1.35, 0.35, T.height], [0.35, T.length / 2, T.bed.floor]];
const HALF_W = T.width / 2;
const ROADS = new Set(['asphalt', 'dirt']); // on big maps the truck is faster there

export function createTruckState() {
  return { p: [0, 0, 0], v: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, steer: 0, spin: 0, ground: true, bump: 0, speed: 0, drift: 0, slip: 0 };
}

export function setTruckPose(s, pose, v) {
  for (let i = 0; i < 3; i++) { s.p[i] = pose.p[i]; s.v[i] = v ? v[i] : 0; }
  s.yaw = pose.yaw; s.pitch = pose.pitch; s.roll = pose.roll; s.steer = pose.steer || 0; s.spin = 0; s.ground = true; s.bump = 0; s.drift = s.slip = 0;
}

/**
 * One fixed step. input = {throttle -1..1, steer -1..1 (left positive), handbrake} or null without a driver.
 * mods = {engine level, nitro: burning now, flipped}. emit('crash', speed) on hard contacts, emit('bump', speed) on hard landings.
 */
export function stepTruck(s, input, dt, world, mods, emit) {
  const v = s.v;
  const throttle = input && !mods.flipped ? input.throttle : 0;
  const handbrake = !input || mods.flipped || input.handbrake;
  s.steer = approach(s.steer, input && !mods.flipped ? input.steer : 0, 4.5 * dt);

  let fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  let vf = v[0] * fx + v[2] * fz, vs = v[0] * -fz + v[2] * fx; // forward and right
  const boost = (1 + mods.engine * UPGRADES.engine.step) * (mods.nitro ? 1 + UPGRADES.nitro.step : 1);
  const water = world.map.waterLevel != null && s.p[1] < world.map.waterLevel - 0.3 ? 0.5 : 1;
  const road = world.map.districts && ROADS.has(world.map.groundType(s.p[0], s.p[2])) ? ROAD_SPEED : 1;
  const top = T.maxSpeed * boost * water * road, back = T.reverse * water;

  if (s.ground) {
    if (throttle > 0) vf = vf < -0.5 ? vf + T.brake * dt : Math.max(vf, Math.min(top, vf + T.accel * boost * throttle * (1.15 - 0.6 * Math.max(0, vf) / top) * dt));
    else if (throttle < 0) vf = vf > 0.5 ? vf - T.brake * dt : Math.min(vf, Math.max(-back, vf - T.accel * 0.8 * dt));
    else vf = approach(vf, 0, 3 * dt);
    if (vf > top) vf = approach(vf, top, 12 * dt);
    // The handbrake breaks the rear loose; the grip comes back slowly and the slide turns into speed again.
    const sliding = input && !mods.flipped && handbrake && Math.abs(vf) > 5;
    s.drift = sliding ? Math.min(1, s.drift + dt * 7) : Math.max(0, s.drift - dt * DRIFT_FADE * (Math.abs(vs) < 1.5 ? 2.5 : 1));
    if (handbrake) vf = approach(vf, 0, (mods.flipped ? 14 : sliding && throttle > 0 ? 2.5 : 7) * dt);
    const side = Math.abs(vs);
    vs *= Math.exp(-lerp(T.grip, DRIFT_GRIP, s.drift) * (mods.grip ?? 1) * dt);
    if (throttle > 0 && s.drift > 0 && vf > 0) vf = Math.min(top, vf + (side - Math.abs(vs)) * 0.7);
    // Turning needs motion; high speed makes the steering heavier, the handbrake makes it sharper.
    const grip = clamp(vf / 5, -1, 1) * (1 - 0.5 * Math.min(1, Math.abs(vf) / T.maxSpeed)) * (1 + 0.5 * s.drift);
    s.spin += (s.steer * T.steer * grip - s.spin) * damp(9 - 4.5 * s.drift, dt);
  } else s.spin *= Math.exp(-0.6 * dt);
  s.slip = vs;
  v[0] = fx * vf - fz * vs; v[2] = fz * vf + fx * vs;
  s.yaw += s.spin * dt;

  s.p[0] += v[0] * dt; s.p[2] += v[2] * dt;
  collide(s, world, emit);

  // Wheels
  fx = -Math.sin(s.yaw); fz = -Math.cos(s.yaw);
  const reach = s.p[1] + CLIMB + 0.25;
  const wheel = (a, b) => world.groundAt(s.p[0] + fx * HALF_BASE * a - fz * HALF_TRACK * b, s.p[2] + fz * HALF_BASE * a + fx * HALF_TRACK * b, reach);
  const fl = wheel(1, -1), fr = wheel(1, 1), bl = wheel(-1, -1), br = wheel(-1, 1);
  const front = (fl + fr) / 2, rear = (bl + br) / 2, floor = (front + rear) / 2;
  const speed = v[0] * fx + v[2] * fz;

  v[1] -= T.gravity * dt;
  s.p[1] += v[1] * dt;
  const wasGround = s.ground;
  if (s.p[1] <= floor + (wasGround && v[1] <= 0.5 && v[1] > -1 ? 0.06 : 0)) {
    // Follow the slope, so a crest at speed throws the truck into the air.
    const climb = clamp(Math.tan(clamp(s.pitch, -0.6, 0.6)) * speed, -14, 9);
    const impact = climb - v[1];
    if (!wasGround && impact > BUMP_MIN) { s.bump = Math.max(s.bump, impact); emit('bump', impact); }
    s.p[1] = Math.abs(floor - s.p[1]) < 0.6 ? lerp(s.p[1], floor, damp(wasGround ? 22 : 40, dt)) : floor;
    v[1] = climb;
    s.ground = true;
  } else s.ground = false;

  if (s.ground) {
    const k = damp(11, dt);
    s.pitch += (Math.atan2(front - rear, T.wheelBase) - s.pitch) * k;
    s.roll += (Math.atan2((fr + br - fl - bl) / 2, HALF_TRACK * 2) + clamp(vs * 0.012 - s.spin * speed * 0.0025, -0.12, 0.12) - s.roll) * k;
  } else {
    s.pitch = clamp(s.pitch - 0.22 * dt, -0.7, 0.7);
    s.roll *= Math.exp(-0.5 * dt);
  }
  const terrain = world.map.heightAt(s.p[0], s.p[2]);
  if (s.p[1] < terrain - 1.2 || !Number.isFinite(s.p[1])) { s.p[1] = terrain; v[1] = 0; }
  s.speed = speed;
}

function collide(s, world, emit) {
  const v = s.v, y1 = s.p[1] + T.height, tilt = Math.sin(clamp(s.pitch, -0.6, 0.6));
  for (let i = 0; i < 3; i++) {
    const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
    const ox = -fx * BODY_Z[i], oz = -fz * BODY_Z[i];
    const [dx, dz, hit] = world.collideCircle(s.p[0] + ox, s.p[2] + oz, BODY_R, s.p[1] + CLIMB - tilt * BODY_Z[i], y1); // on a slope the nose is higher than the tail
    const d = Math.hypot(dx, dz);
    if (!hit || d < 1e-5) continue;
    s.p[0] += dx; s.p[2] += dz;
    const nx = dx / d, nz = dz / d;
    // An off-centre hit turns the truck along the obstacle.
    s.yaw += clamp((oz * nx - ox * nz) * d * 0.35, -0.05, 0.05);
    const into = v[0] * nx + v[2] * nz;
    if (into >= 0) continue;
    // A corner or a pole beside the middle is scraped past instead of stopping the truck dead.
    const side = -(nx * -fz + nz * fx) * Math.sign(-BODY_Z[i] || 1), glance = Math.min(1, Math.abs(side) * 1.6);
    const bounce = 1.3 - 0.25 * glance;
    v[0] -= nx * into * bounce; v[2] -= nz * into * bounce;
    let tx = -nz, tz = nx;
    if (v[0] * tx + v[2] * tz < 0) { tx = -tx; tz = -tz; }
    const past = -into * 0.5 * glance;
    v[0] += tx * past; v[2] += tz * past;
    const keep = 1 - Math.min(0.35, -into * 0.03) * (1 - 0.7 * glance);
    v[0] *= keep; v[2] *= keep;
    if (into < -4) { s.spin *= 0.5; emit('crash', -into); }
  }
}

const rel = [0, 0, 0], loc = [0, 0, 0], out = [0, 0, 0];

/** World position of a truck-local point. */
export function truckPoint(pose, local, result) {
  rotateByPose(pose, local, result);
  result[0] += pose.p[0]; result[1] += pose.p[1]; result[2] += pose.p[2];
  return result;
}

export function toTruckLocal(pose, p, result) {
  rel[0] = p[0] - pose.p[0]; rel[1] = p[1] - pose.p[1]; rel[2] = p[2] - pose.p[2];
  return unrotateByPose(pose, rel, result);
}

/**
 * Keeps an actor on foot out of the truck and lets it stand on the bed, hood and roof.
 * last = pose used in the previous step (carries riders along), vel = truck velocity. While s.onTruck is set
 * the actor's velocity is relative to the truck. Returns 'stand', 'push' or null.
 */
export function resolveOnTruck(s, radius, height, pose, last, vel) {
  const result = contact(s, radius, height, pose, last, vel);
  const on = result === 'stand';
  if (on !== !!s.onTruck) {
    const k = on ? -1 : 1;
    s.v[0] += vel[0] * k; s.v[2] += vel[2] * k;
    s.onTruck = on;
  }
  return result;
}

function contact(s, radius, height, pose, last, vel) {
  toTruckLocal(pose, s.p, loc);
  if (Math.abs(loc[0]) > HALF_W + radius || Math.abs(loc[2]) > T.length / 2 + radius || loc[1] > T.height + 0.6 || loc[1] < -height) return null;
  // Highest part under the feet that can be stood on, judged in the old pose: a rider moves with the truck.
  toTruckLocal(last, s.p, loc);
  let stand = -1;
  for (const [z0, z1, top] of PARTS) {
    if (Math.abs(loc[0]) < HALF_W + radius * 0.4 && loc[2] > z0 - radius * 0.4 && loc[2] < z1 + radius * 0.4
      && loc[1] >= top - 0.35 && loc[1] <= top + 0.05 && top > stand) stand = top;
  }
  const standing = stand >= 0 && s.v[1] <= 0.6;
  if (standing) {
    loc[1] = stand;
    truckPoint(pose, loc, s.p);
    s.v[1] = 0; s.ground = true; s.flags |= F.GROUND;
  }
  toTruckLocal(pose, s.p, loc);
  let best = Infinity, ax = 0, az = 0;
  for (const [z0, z1, top] of PARTS) {
    if (loc[1] >= top - 0.02 || loc[1] + height < 0.3) continue;
    const l = loc[0] + HALF_W + radius, r = HALF_W + radius - loc[0], f = loc[2] - z0 + radius, b = z1 + radius - loc[2];
    if (l <= 0 || r <= 0 || f <= 0 || b <= 0) continue;
    // Seams between the parts are not exits, except above the lower neighbour.
    const front = z0 === PARTS[0][0] || loc[1] >= PARTS[PARTS.findIndex((q) => q[0] === z0) - 1][2] - 0.02;
    const rear = z1 === PARTS[2][1] || loc[1] >= PARTS[PARTS.findIndex((q) => q[1] === z1) + 1][2] - 0.02;
    const m = Math.min(l, r, front ? f : Infinity, rear ? b : Infinity);
    if (m >= best) continue;
    best = m;
    ax = m === l ? -1 : m === r ? 1 : 0;
    az = ax ? 0 : m === f ? -1 : 1;
  }
  if (best === Infinity) return standing ? 'stand' : null;
  loc[0] = ax; loc[1] = 0; loc[2] = az;
  rotateByPose(pose, loc, out);
  s.p[0] += out[0] * best; s.p[2] += out[2] * best;
  const k = s.onTruck ? 0 : 1; // a rider's velocity is already relative to the truck
  const into = (s.v[0] - vel[0] * k) * out[0] + (s.v[2] - vel[2] * k) * out[2];
  if (into < 0) { s.v[0] -= out[0] * into; s.v[2] -= out[2] * into; }
  return standing ? 'stand' : 'push';
}

/** Distance along a world ray to the truck body, or Infinity. A start inside the body is ignored. */
export function rayTruck(pose, o, d, max) {
  toTruckLocal(pose, o, loc);
  unrotateByPose(pose, d, out);
  let best = Infinity;
  for (const [z0, z1, top] of PARTS) {
    let t0 = -Infinity, t1 = max;
    for (let i = 0; i < 3; i++) {
      const lo = i === 0 ? -HALF_W : i === 1 ? 0.3 : z0, hi = i === 0 ? HALF_W : i === 1 ? top : z1;
      if (Math.abs(out[i]) < 1e-9) { if (loc[i] < lo || loc[i] > hi) t0 = Infinity; continue; }
      const a = (lo - loc[i]) / out[i], b = (hi - loc[i]) / out[i];
      t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    if (t0 >= 0 && t0 <= t1 && t0 < best) best = t0;
  }
  return best;
}
