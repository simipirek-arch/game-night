// Hunter movement: sprint, slide, slide-hop, wallrun, wall jump, ledge mantle, lean. Pure code without DOM or three.js.
import { HUNTER as H, F } from '../../shared/defs.js';
import { DEG, approach, clamp, damp } from './math.js';
import { afterMove, airMove, applyLeash, baseState, groundMove, slopeAt, waterFactor, wishDir } from './movement.js';

const COYOTE = 0.12, JUMP_BUFFER = 0.15, SLIDE_BUFFER = 0.18;
const SLIDE_MIN = 6.2;      // speed needed to start a slide
const SLIDE_STOP = 3.6;     // a slower slide becomes a crouch walk
const SLIDE_GAIN = 4.8;     // the boost never adds more than this
const CROUCH_SPEED = 3.2;
const HOP_GAIN = 0.7, HOP_CAP = 14; // jumping out of a slide adds a little speed up to the cap
const MOMENTUM = 0.18;      // seconds without ground friction on extra speed after a landing or a slide
const WALL_REACH = 0.55;    // gap between the body and the wall that still counts
const WALL_MIN_SPEED = 3.6;
const WALL_COYOTE = 0.14;   // a wall jump is still possible this long after leaving the wall
const WALL_KEEP = 0.9;      // share of the speed before touching the wall that goes along it
export const MANTLE = { high: 2.2, air: 1.4, low: 0.6, base: 0.13, perMetre: 0.1 }; // ledge heights in metres, time = base + height * perMetre
const WALL_ROLL = 13 * DEG;

const wish = [0, 0], grad = [0, 0];
const probe = [0, 0, 0], dir = [0, 0, 0];
const from = [0, 0, 0];
const capsule = { radius: H.radius, height: H.height, step: 0.55 };

export function createHunterState() {
  return Object.assign(baseState(), {
    eye: H.eye, prevEye: H.eye, slide: false, slideCd: 0,
    wall: null, wallTime: 0, wallCd: 0, lastWall: null, wallJumped: false,
    lean: 0, prevLean: 0, roll: 0, prevRoll: 0,
    slideBuf: 0, keep: 0, groundY: 0, rush: 0, wallCoyote: 0, offWall: false,
    mantle: 0, mantleTime: 0, mantleLow: false, mantleFrom: [0, 0, 0], mantleTo: [0, 0, 0], mantleDir: [0, 0], mantleSpeed: 0,
  });
}

export function resetHunter(s) {
  s.slide = false; s.slideCd = 0; s.wall = null; s.wallTime = H.wallrunTime; s.wallCd = 0; s.lastWall = null; s.wallJumped = false;
  s.lean = s.prevLean = s.roll = s.prevRoll = 0; s.eye = s.prevEye = H.eye;
  s.slideBuf = s.keep = s.rush = s.wallCoyote = s.mantle = 0; s.offWall = false; s.groundY = s.p[1];
}

/** Looks for a flat vertical wall beside the actor. Returns its normal or null. */
function findWall(s, world) {
  const speed = Math.hypot(s.v[0], s.v[2]);
  // Along the motion when moving, otherwise along the view.
  const fx = speed > 1 ? s.v[0] / speed : -Math.sin(s.yaw), fz = speed > 1 ? s.v[2] / speed : -Math.cos(s.yaw);
  for (let side = -1; side <= 1; side += 2) {
    dir[0] = -fz * side; dir[1] = 0; dir[2] = fx * side;
    probe[0] = s.p[0]; probe[1] = s.p[1] + 0.9; probe[2] = s.p[2];
    const hit = world.raycast(probe, dir, H.radius + WALL_REACH);
    if (!hit || Math.abs(hit.normal[1]) > 0.2) continue;
    // A second probe further ahead rejects trees and poles.
    probe[0] += fx * 0.45; probe[2] += fz * 0.45;
    const ahead = world.raycast(probe, dir, H.radius + WALL_REACH + 0.35);
    if (ahead && Math.abs(ahead.normal[1]) < 0.2 && ahead.normal[0] * hit.normal[0] + ahead.normal[2] * hit.normal[2] > 0.95) return hit.normal;
  }
  return null;
}

const sameWall = (a, b) => a && b && a[0] * b[0] + a[2] * b[2] > 0.9;

function wallJump(s, n, emit) {
  const along = s.v[0] * n[0] + s.v[2] * n[2];
  s.v[0] += n[0] * (H.wallJump[0] - along); s.v[2] += n[2] * (H.wallJump[0] - along);
  s.v[1] = H.wallJump[1];
  s.lastWall = n; s.wall = null; s.wallCd = 0.25; s.wallCoyote = 0; s.wallJumped = s.offWall = true; s.jumpBuf = 0;
  emit('jump');
}

function canStand(s, world) {
  dir[0] = 0; dir[1] = 1; dir[2] = 0;
  const r = H.radius * 0.7, reach = H.height - 0.5;
  for (let i = 0; i < 5; i++) {
    probe[0] = s.p[0] + (i === 1 ? r : i === 2 ? -r : 0);
    probe[1] = s.p[1] + 0.5;
    probe[2] = s.p[2] + (i === 3 ? r : i === 4 ? -r : 0);
    if (world.raycast(probe, dir, reach)) return false;
  }
  return true;
}

function wallrun(s, input, world, dt, emit) {
  if (s.ground) { s.wall = null; s.wallTime = H.wallrunTime; s.lastWall = null; s.wallJumped = false; return; }
  if (s.wallCd > 0) return;
  const running = s.wall !== null;
  const wantsJump = s.jumpBuf > 0;
  s.wallCoyote = running ? WALL_COYOTE : Math.max(0, s.wallCoyote - dt);
  if (!running && !wantsJump && (input.forward <= 0 || s.v[1] > 6.6 || s.v[1] < -13)) return;
  const n = findWall(s, world);
  if (!n) {
    if (running) s.lastWall = s.wall;
    s.wall = null;
    if (wantsJump && s.wallCoyote > 0 && s.lastWall) wallJump(s, s.lastWall, emit);
    return;
  }
  if (wantsJump && s.coyote <= 0 && (running || !s.wallJumped || !sameWall(n, s.lastWall))) { wallJump(s, n, emit); return; }
  if (sameWall(n, s.lastWall) && !running) return; // one run per wall until another wall or the ground
  const into = s.v[0] * n[0] + s.v[2] * n[2];
  let tx = s.v[0] - into * n[0], tz = s.v[2] - into * n[2], along = Math.hypot(tx, tz);
  // Running into the wall at an angle does not cost the run: the speed turns along the wall.
  if (!running && along > 1.5 && along < s.rush * WALL_KEEP && along > s.rush * 0.4) { const k = s.rush * WALL_KEEP / along; tx *= k; tz *= k; along *= k; }
  const clearance = running || s.p[1] - world.groundAt(s.p[0], s.p[2], s.p[1] + 0.1) > 0.5;
  if (!clearance || along < WALL_MIN_SPEED || into > 3 || input.forward <= 0 || input.crouch || s.wallTime <= 0) {
    if (running) { s.lastWall = n; s.wall = null; }
    return;
  }
  if (!running) {
    s.wallTime = H.wallrunTime;
    if (s.v[1] < 0) s.v[1] *= 0.25;
    s.v[1] = Math.min(s.v[1] + 1.2, Math.max(4.5, s.v[1]));
    s.offWall = true;
    emit('wallrun');
  }
  s.wall = n;
  s.wallTime -= dt;
  const speed = along < H.wallrunSpeed ? Math.min(H.wallrunSpeed, along + 18 * dt) : along;
  s.v[0] = tx / along * speed - n[0] * 0.8; s.v[2] = tz / along * speed - n[2] * 0.8;
}

function slideAndCrouch(s, input, world, dt, emit) {
  s.slideCd = Math.max(0, s.slideCd - dt);
  s.slideBuf = input.crouchPressed ? SLIDE_BUFFER : Math.max(0, s.slideBuf - dt);
  const speed = Math.hypot(s.v[0], s.v[2]);
  if (s.slide && (!input.crouch || (s.ground && speed < SLIDE_STOP))) { // letting go cancels the slide and keeps its speed for a moment
    if (!input.crouch) s.keep = MOMENTUM;
    s.slide = false; s.slideCd = H.slideCooldown;
  }
  if (input.crouch && !s.slide && s.ground && speed > SLIDE_MIN && (s.slideBuf > 0 || !s.crouch || s.landed)) {
    s.slide = true; s.slideBuf = 0;
    if (s.slideCd <= 0 && speed < H.slideBoost) {
      const k = Math.min(H.slideBoost, speed + SLIDE_GAIN) / speed;
      s.v[0] *= k; s.v[2] *= k;
    }
    s.slideCd = H.slideCooldown;
    emit('slide');
  }
  if (input.crouch) s.crouch = true;
  else if (s.crouch && canStand(s, world)) s.crouch = false;
}

/**
 * One fixed step. input = {forward, right, jump, jumpPressed, sprint, crouch, crouchPressed, lean};
 * mods = {speed, leash, frozen, aim}; emit(name, value) reports jump, land, slide, wallrun, mantle.
 */
export function stepHunter(s, input, dt, world, mods, emit) {
  for (let i = 0; i < 3; i++) s.prev[i] = s.p[i];
  s.prevEye = s.eye; s.prevLean = s.lean; s.prevRoll = s.roll;
  const v = s.v, wasGround = s.ground;
  const moving = mods.frozen ? 0 : wishDir(input, s.yaw, wish);
  s.coyote = s.ground ? COYOTE : Math.max(0, s.coyote - dt);
  s.jumpBuf = input.jumpPressed && !mods.frozen ? JUMP_BUFFER : Math.max(0, s.jumpBuf - dt);
  s.wallCd = Math.max(0, s.wallCd - dt);

  s.keep = Math.max(0, s.keep - dt);
  if (s.ground) { s.groundY = s.p[1]; s.offWall = false; }

  if (s.mantle > 0) { climb(s, input, dt); finish(s, input, mods, dt, false); return; }
  if (!mods.frozen && tryMantle(s, input, world, emit)) { climb(s, input, dt); finish(s, input, mods, dt, false); return; }
  slideAndCrouch(s, input, world, dt, emit);
  s.landed = false;
  wallrun(s, input, world, dt, emit);

  const water = waterFactor(world.map, s.p);
  const sprinting = input.sprint && input.forward > 0 && !mods.aim && !s.crouch && moving === 1;
  let target = (s.crouch && s.ground ? CROUCH_SPEED : sprinting ? H.sprint : H.walk) * mods.speed * water;
  if (mods.aim) target *= 0.75;

  if (s.jumpBuf > 0 && s.coyote > 0 && (!s.crouch || s.slide || canStand(s, world))) {
    v[1] = H.jump; s.jumpBuf = 0; s.coyote = 0; s.ground = false;
    if (s.slide) {
      const speed = Math.hypot(v[0], v[2]), k = speed > 1 ? Math.max(speed, Math.min(HOP_CAP, speed + HOP_GAIN)) / speed : 1;
      v[0] *= k; v[2] *= k;
      s.slide = false; s.slideCd = H.slideCooldown;
    }
    emit('jump');
  }
  if (s.slide && s.ground) {
    slopeAt(world, s.p, grad);
    v[0] -= H.gravity * 0.8 * grad[0] * dt; v[2] -= H.gravity * 0.8 * grad[1] * dt;
    const speed = Math.hypot(v[0], v[2]);
    const k = Math.exp(-H.slideFriction * (water < 1 ? 2.5 : 1) * dt);
    v[0] *= k; v[2] *= k;
    if (moving && speed > 1) { // steer without changing the speed
      v[0] += wish[0] * 9 * dt; v[2] += wish[1] * 9 * dt;
      const now = Math.hypot(v[0], v[2]), cap = speed * k;
      if (now > cap) { v[0] *= cap / now; v[2] *= cap / now; }
    }
  } else if (s.ground) groundMove(v, wish, moving, target, H.accel, H.friction, dt, s.keep > 0 ? 1 : 0);
  else if (!s.wall) airMove(v, wish, moving, Math.max(target, H.walk * mods.speed), H.airAccel, dt);

  v[1] -= (s.wall ? H.wallrunGravity : H.gravity) * (mods.gravity ?? 1) * dt;
  if (s.ground && v[1] < 0) v[1] = -0.5;
  v[1] = Math.max(v[1], -45);

  const oldY = s.p[1], fall = -v[1];
  s.rush = Math.max(Math.hypot(v[0], v[2]), s.rush - 30 * dt); // speed just before a wall takes it
  capsule.height = s.crouch ? H.crouchHeight : H.height;
  s.ground = world.moveCapsule(s.p, v, dt, capsule).ground;
  if (s.ground && !wasGround) { s.landed = true; s.keep = MOMENTUM; }
  if (s.ground) s.wall = null;
  s.leashed = applyLeash(s, mods.leash, dt);
  afterMove(s, world, dt, wasGround, oldY, fall, emit);
  finish(s, input, mods, dt, sprinting);
}

/**
 * Ledge in front of a hunter who moves towards it in the air: starts pulling up. The place on top must be free.
 * From the ground (a jump) ledges up to MANTLE.high can be reached, off a wall up to MANTLE.air above the feet.
 */
function tryMantle(s, input, world, emit) {
  if (s.ground || s.wall || input.forward <= 0 || input.crouch && !input.jump) return false;
  if (!input.jump && s.v[1] > 2.5) return false;
  const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  // Not while flying past or away from the ledge.
  if (s.v[0] * fx + s.v[2] * fz < -1) return false;
  const limit = Math.max(s.offWall ? s.p[1] + MANTLE.air : s.groundY + MANTLE.high, s.p[1] + 0.9);
  const x = s.p[0] + fx * (H.radius + 0.4), z = s.p[2] + fz * (H.radius + 0.4);
  const top = world.groundAt(x, z, Math.min(limit, s.p[1] + MANTLE.high));
  const rise = top - s.p[1];
  if (rise < (s.v[1] > 0 ? MANTLE.low : 0.35)) return false;
  // Slopes are walked, not climbed: there has to be a face in front of the body.
  from[0] = s.p[0]; from[1] = top - 0.12; from[2] = s.p[2];
  dir[0] = fx; dir[1] = 0; dir[2] = fz;
  const face = world.raycast(from, dir, H.radius + 0.4);
  if (!face || Math.abs(face.normal[1]) > 0.3 || face.normal[0] * fx + face.normal[2] * fz > -0.45) return false;
  if (!roomAt(world, x, z, top, H.crouchHeight) || !roomAt(world, s.p[0], s.p[2], top, H.crouchHeight)) return false;
  s.mantleLow = !roomAt(world, x, z, top, H.height);
  for (let i = 0; i < 3; i++) s.mantleFrom[i] = s.p[i];
  s.mantleTo[0] = x; s.mantleTo[1] = top; s.mantleTo[2] = z;
  s.mantleDir[0] = fx; s.mantleDir[1] = fz;
  s.mantleSpeed = Math.min(H.sprint, Math.max(4.5, s.rush));
  s.mantleTime = s.mantle = MANTLE.base + Math.max(0, rise) * MANTLE.perMetre;
  s.slide = false; s.jumpBuf = 0; s.coyote = 0;
  emit('mantle', rise);
  return true;
}

/** Is there space for a body of this height standing on y? */
function roomAt(world, x, z, y, height) {
  if (world.collideCircle(x, z, H.radius * 0.95, y + 0.15, y + height)[2]) return false;
  probe[0] = x; probe[1] = y + 0.2; probe[2] = z;
  dir[0] = 0; dir[1] = 1; dir[2] = 0;
  return !world.raycast(probe, dir, height - 0.2);
}

/** Up first, then over the edge; the way was checked, so there is no collision on it. */
function climb(s, input, dt) {
  s.mantle -= dt;
  const t = clamp(1 - s.mantle / s.mantleTime, 0, 1);
  const up = Math.min(1, t / 0.72), over = clamp((t - 0.4) / 0.6, 0, 1);
  const a = s.mantleFrom, b = s.mantleTo, y = s.p[1];
  s.p[0] = a[0] + (b[0] - a[0]) * over; s.p[2] = a[2] + (b[2] - a[2]) * over;
  s.p[1] = a[1] + (b[1] - a[1]) * (1 - (1 - up) * (1 - up));
  s.v[0] = s.mantleDir[0] * s.mantleSpeed * over; s.v[2] = s.mantleDir[1] * s.mantleSpeed * over;
  s.v[1] = (s.p[1] - y) / dt;
  s.crouch = s.mantleLow || input.crouch;
  s.stepY *= Math.exp(-14 * dt); s.dip *= Math.exp(-10 * dt); s.dipV = 0;
  if (s.mantle > 0) return;
  s.mantle = 0; s.v[1] = 0; s.ground = true; s.groundY = s.p[1]; s.keep = MOMENTUM; s.coyote = COYOTE;
  s.dipV = -0.9;
}

/** Eye height, lean, camera roll and the flags for the network. */
function finish(s, input, mods, dt, sprinting) {
  s.eye += ((s.crouch ? H.crouchEye : H.eye) - s.eye) * damp(16, dt);
  s.lean = approach(s.lean, mods.frozen || s.wall ? 0 : clamp(input.lean, -1, 1), 7 * dt);
  const side = s.wall ? Math.sign(Math.cos(s.yaw) * s.wall[0] - Math.sin(s.yaw) * s.wall[2]) || 1 : 0; // +1: wall on the left
  s.roll += ((s.wall ? -side * WALL_ROLL : 0) + (s.slide ? 2.5 * DEG : 0) + (s.mantle > 0 ? 3 * DEG : 0) - s.lean * H.leanAngle * DEG - s.roll) * damp(12, dt);

  s.sprinting = sprinting && s.ground;
  s.flags = (s.ground ? F.GROUND : 0) | (s.slide ? F.SLIDE : 0) | (s.crouch ? F.CROUCH : 0) | (s.sprinting ? F.SPRINT : 0)
    | (s.wall ? F.WALLRUN | (side > 0 ? F.WALL_LEFT : 0) : 0) | (s.lean < -0.5 ? F.LEAN_L : s.lean > 0.5 ? F.LEAN_R : 0);
}

/** Sideways camera offset for the lean, shortened so that the eye never enters a wall. eye = world position. */
export function leanOffset(lean, yaw, eye, world) {
  if (Math.abs(lean) < 0.01) return 0;
  const side = Math.sign(lean), want = Math.abs(lean) * H.leanOffset;
  dir[0] = Math.cos(yaw) * side; dir[1] = 0; dir[2] = -Math.sin(yaw) * side;
  const hit = world.raycast(eye, dir, want + 0.2);
  return side * (hit ? Math.max(0, Math.min(want, hit.dist - 0.2)) : want);
}
