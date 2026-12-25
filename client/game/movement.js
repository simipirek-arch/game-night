// Ground and air motion shared by hunters and animals. Pure code, tested in test/movement.test.js.
import { clamp } from './math.js';

const WATER_SPEED = 0.6;

/** Horizontal wish direction from the input, normalised, written to out as [x, z]. Returns 0 when idle, else 1. */
export function wishDir(input, yaw, out) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  const x = -s * input.forward + c * input.right, z = -c * input.forward - s * input.right;
  const l = Math.hypot(x, z);
  if (l < 0.01) { out[0] = 0; out[1] = 0; return 0; }
  out[0] = x / l; out[1] = z / l;
  return 1;
}

/**
 * Quick start, stop and turn, while speed above the target (from slides and jumps) bleeds off gently.
 * keep 0..1 = share of that momentum loss which is switched off for a moment (just landed or just left a slide).
 */
export function groundMove(v, wish, moving, target, accel, friction, dt, keep = 0) {
  const speed = Math.hypot(v[0], v[2]);
  if (!moving) {
    const drop = (Math.max(speed, 3) * friction * 1.25 + 16) * dt * (1 - keep * 0.7);
    const k = speed > drop ? (speed - drop) / speed : 0;
    v[0] *= k; v[2] *= k;
    return;
  }
  const goal = speed > target ? Math.max(target, speed - ((speed - target) * friction * 0.35 + 2) * (1 - keep) * dt) : target;
  const dx = wish[0] * goal - v[0], dz = wish[1] * goal - v[2];
  // The first steps are quicker, and so is turning against the motion: a counter-strafe stops at once.
  const against = speed > 0.5 ? Math.max(0, -(v[0] * wish[0] + v[2] * wish[1]) / speed) : 0;
  const start = speed < target * 0.5 ? 0.5 : 0;
  const d = Math.hypot(dx, dz), step = accel * (1 + start + against * 0.9) * dt;
  if (d <= step) { v[0] += dx; v[2] += dz; } else { v[0] += dx / d * step; v[2] += dz / d * step; }
}

/** Steers in the air without losing or gaining speed above the target. */
export function airMove(v, wish, moving, target, accel, dt) {
  if (!moving) return;
  const before = Math.hypot(v[0], v[2]);
  const add = clamp(target - (v[0] * wish[0] + v[2] * wish[1]), 0, accel * dt);
  v[0] += wish[0] * add; v[2] += wish[1] * add;
  const after = Math.hypot(v[0], v[2]), cap = Math.max(before, target);
  if (after > cap) { v[0] *= cap / after; v[2] *= cap / after; }
}

/** Steps shared state after the capsule moved: smooth stairs, landing dip, rescue from below the terrain. */
export function afterMove(s, world, dt, wasGround, oldY, fallSpeed, emit) {
  const dy = s.p[1] - oldY;
  if (wasGround && s.ground && Math.abs(dy) > 0.06 && Math.abs(dy) > Math.hypot(s.v[0], s.v[2]) * dt * 1.2) s.stepY = clamp(s.stepY - dy, -0.7, 0.7);
  s.stepY *= Math.exp(-14 * dt);
  if (s.ground && !wasGround && fallSpeed > 3) {
    s.dipV -= Math.min(fallSpeed, 18) * 0.16;
    emit('land', fallSpeed);
  }
  // Critically damped spring for the landing dip of the camera.
  s.dipV += (-s.dip * 220 - s.dipV * 26) * dt;
  s.dip = clamp(s.dip + s.dipV * dt, -0.4, 0.1);
  const floor = world.map.heightAt(s.p[0], s.p[2]);
  if (s.p[1] < floor - 0.5 || !Number.isFinite(s.p[1])) {
    s.p[1] = Number.isFinite(floor) ? floor : 0;
    if (s.v[1] < 0) s.v[1] = 0;
    s.ground = true;
  }
}

const LEASH_PULL = 24; // m/s; faster than anything moves, yet no jump for somebody who starts outside

/** Keeps the actor inside a circle (prep phase at the shop). leash = {x, z, r} or null. Returns true at the edge. */
export function applyLeash(s, leash, dt) {
  if (!leash) return false;
  const dx = s.p[0] - leash.x, dz = s.p[2] - leash.z, d = Math.hypot(dx, dz);
  if (d <= leash.r) return false;
  const k = Math.max(leash.r, d - LEASH_PULL * dt) / d;
  s.p[0] = leash.x + dx * k; s.p[2] = leash.z + dz * k;
  const out = (s.v[0] * dx + s.v[2] * dz) / d;
  if (out > 0) { s.v[0] -= dx / d * out; s.v[2] -= dz / d * out; }
  return true;
}

export function waterFactor(map, p) {
  return map.waterLevel != null && p[1] < map.waterLevel - 0.25 ? WATER_SPEED : 1;
}

/** Downhill gradient of the walkable surface, written to out as [gx, gz]. Ledges count as flat. */
export function slopeAt(world, p, out) {
  const e = 0.35, top = p[1] + 0.5;
  const gx = world.groundAt(p[0] + e, p[2], top) - world.groundAt(p[0] - e, p[2], top);
  const gz = world.groundAt(p[0], p[2] + e, top) - world.groundAt(p[0], p[2] - e, top);
  out[0] = Math.abs(gx) < 0.7 ? gx / (2 * e) : 0;
  out[1] = Math.abs(gz) < 0.7 ? gz / (2 * e) : 0;
  return out;
}

/** State fields that both kinds of actor have. */
export function baseState() {
  return {
    p: [0, 0, 0], v: [0, 0, 0], prev: [0, 0, 0], yaw: 0, pitch: 0,
    ground: false, eye: 1.6, prevEye: 1.6, stepY: 0, dip: 0, dipV: 0,
    coyote: 0, jumpBuf: 0, crouch: false, flags: 0,
  };
}

/** Teleport: no interpolation from the old place, no leftover motion. */
export function resetState(s, p, yaw) {
  for (let i = 0; i < 3; i++) { s.p[i] = p[i]; s.prev[i] = p[i]; s.v[i] = 0; }
  if (Number.isFinite(yaw)) s.yaw = yaw;
  s.pitch = 0; s.ground = false; s.stepY = s.dip = s.dipV = 0; s.coyote = s.jumpBuf = 0; s.crouch = false; s.flags = 0;
}
