// Animal movement and movement abilities. Pure code without DOM or three.js.
import { F } from '../../shared/defs.js';
import { clamp, damp, lookDir } from './math.js';
import { afterMove, airMove, applyLeash, baseState, groundMove, waterFactor, wishDir } from './movement.js';

const COYOTE = 0.1, JUMP_BUFFER = 0.12;
const ACCEL = 55, AIR_ACCEL = 24, FRICTION = 8;
const POUNCE_TIME = 1.0;
const TIRED_UNTIL = 1.5; // an exhausted duck glides until it has this much stamina again
const DIVE_TURN = 2.5;     // how fast a dive follows the view
const BURROW_EYE = 0.32, BURROW_FALL = 0.25; // seconds without ground before a burrow ends
const POP_OUT = 5;

const wish = [0, 0], look = [0, 0, 0], goal = [0, 0, 0];
const capsule = { radius: 0.4, height: 1, step: 0.55 };

export function createAnimalState() {
  return Object.assign(baseState(), { fly: false, stamina: 0, tired: false, dash: null, dashTime: 0, chargeDir: [0, 0], diveDir: [0, 0, 0], burrow: 0, falling: 0, roll: 0, prevRoll: 0 });
}

export function resetAnimal(s, spec) {
  s.fly = false; s.tired = false; s.stamina = spec.fly ? spec.fly.stamina : 0; s.dash = null; s.dashTime = 0; s.burrow = 0;
  s.eye = s.prevEye = spec.eye; s.roll = s.prevRoll = 0;
}

/** Starts the movement part of an ability. Returns false for abilities that do not move the animal. */
export function startAbility(s, spec) {
  const a = spec.ability;
  const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw);
  if (a.type === 'leap' || a.type === 'pounce') {
    s.v[0] = fx * a.forward; s.v[2] = fz * a.forward; s.v[1] = a.up;
    s.ground = false; s.dash = a.type; s.dashTime = POUNCE_TIME;
    return true;
  }
  if (a.type === 'charge') {
    s.dash = 'charge'; s.dashTime = a.time; s.chargeDir[0] = fx; s.chargeDir[1] = fz;
    return true;
  }
  return false;
}

/** Starts the movement part of the special ability. Returns false when it cannot be used here (dive: in the air, burrow: on the ground). */
export function startSpecial(s, spec) {
  const a = spec.special;
  if (a.type === 'dive') {
    if (s.ground) return false;
    lookDir(s.yaw, Math.min(0, s.pitch), s.diveDir);
    s.dash = 'dive'; s.dashTime = a.time;
  } else if (a.type === 'burrow') {
    if (!s.ground || s.onTruck) return false;
    s.burrow = a.time; s.falling = 0;
    stopDash(s);
  }
  return true;
}

/** The rabbit jumps out of the ground. */
export function endBurrow(s, emit) {
  s.burrow = 0;
  s.v[1] = POP_OUT; s.ground = false;
  emit?.('unburrow');
}

export function stopDash(s) { s.dash = null; s.dashTime = 0; }

function flyMove(s, spec, input, dt) {
  const fly = spec.fly, v = s.v;
  lookDir(s.yaw, s.pitch, look);
  const rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw);
  const powered = !s.tired && (input.jump || input.forward !== 0 || input.right !== 0) && !input.crouch;
  if (powered) {
    const speed = input.sprint && input.forward > 0 ? fly.boost : fly.speed;
    goal[0] = look[0] * input.forward * speed + rx * input.right * speed * 0.6;
    goal[1] = look[1] * input.forward * speed + (input.jump ? 7 : 0);
    goal[2] = look[2] * input.forward * speed + rz * input.right * speed * 0.6;
    s.stamina -= (speed === fly.boost ? 1.7 : 1) * dt;
    if (s.stamina <= 0) { s.stamina = 0; s.tired = true; }
  } else {
    // Glide: sink slowly, faster when diving with C or when looking down.
    const forward = Math.max(0, input.forward) * fly.speed * 0.85;
    const sink = input.crouch ? -10 : -2.4 + Math.min(0, look[1]) * 8;
    goal[0] = -Math.sin(s.yaw) * forward + rx * input.right * 4;
    goal[1] = sink;
    goal[2] = -Math.cos(s.yaw) * forward + rz * input.right * 4;
    s.stamina = Math.min(fly.stamina, s.stamina + fly.recover * 0.25 * dt);
    if (s.stamina > TIRED_UNTIL) s.tired = false;
  }
  const k = damp(powered ? 3.6 : 2.2, dt);
  for (let i = 0; i < 3; i++) v[i] += (goal[i] - v[i]) * k;
}

/** One fixed step. Same input and mods as stepHunter; spec = ANIMALS[species]. */
export function stepAnimal(s, spec, input, dt, world, mods, emit) {
  for (let i = 0; i < 3; i++) s.prev[i] = s.p[i];
  s.prevEye = s.eye; s.prevRoll = s.roll;
  const v = s.v, wasGround = s.ground;
  const moving = mods.frozen ? 0 : wishDir(input, s.yaw, wish);
  s.coyote = s.ground ? COYOTE : Math.max(0, s.coyote - dt);
  s.jumpBuf = input.jumpPressed && !mods.frozen ? JUMP_BUFFER : Math.max(0, s.jumpBuf - dt);
  s.crouch = input.crouch && s.ground && s.burrow <= 0;

  if (s.dash) {
    s.dashTime -= dt;
    if (s.dashTime <= 0 || ((s.dash === 'leap' || s.dash === 'pounce') && s.ground && s.dashTime < POUNCE_TIME - 0.15)) stopDash(s);
  }
  if (s.burrow > 0) {
    s.burrow -= dt; s.jumpBuf = 0;
    s.falling = s.ground ? 0 : s.falling + dt;
    if (s.burrow <= 0 || s.falling > BURROW_FALL || s.onTruck) endBurrow(s, emit);
  }
  const water = waterFactor(world.map, s.p);
  const target = (s.burrow > 0 ? spec.special.speed : s.crouch ? spec.walk * 0.45 : input.sprint && input.forward > 0 ? spec.sprint : spec.walk) * mods.speed * water;

  if (s.jumpBuf > 0 && s.coyote > 0) {
    v[1] = spec.jump; s.jumpBuf = 0; s.coyote = 0; s.ground = false;
    emit('jump');
  } else if (spec.fly && !s.fly && !s.ground && !s.tired && s.stamina > 0.3 && (input.jumpPressed || (input.jump && v[1] < 1.5))) {
    s.fly = true;
    v[1] = Math.max(v[1], 4);
    emit('flap');
  }
  if (spec.fly && s.ground) {
    s.fly = false;
    s.stamina = Math.min(spec.fly.stamina, s.stamina + spec.fly.recover * dt);
    if (s.stamina > TIRED_UNTIL) s.tired = false;
  }

  if (s.dash === 'charge') {
    // The charge turns slowly towards the view.
    const k = damp(1.6, dt);
    s.chargeDir[0] += (-Math.sin(s.yaw) - s.chargeDir[0]) * k; s.chargeDir[1] += (-Math.cos(s.yaw) - s.chargeDir[1]) * k;
    const l = Math.hypot(s.chargeDir[0], s.chargeDir[1]) || 1, speed = spec.ability.speed * water, q = damp(14, dt);
    v[0] += (s.chargeDir[0] / l * speed - v[0]) * q; v[2] += (s.chargeDir[1] / l * speed - v[2]) * q;
  } else if (s.dash === 'dive') {
    lookDir(s.yaw, Math.min(0, s.pitch), look);
    const k = damp(DIVE_TURN, dt), q = damp(16, dt);
    let l = 0;
    for (let i = 0; i < 3; i++) { s.diveDir[i] += (look[i] - s.diveDir[i]) * k; l += s.diveDir[i] ** 2; }
    for (let i = 0; i < 3; i++) v[i] += (s.diveDir[i] / Math.sqrt(l || 1) * spec.special.speed - v[i]) * q;
  } else if (s.fly) flyMove(s, spec, input, dt);
  else if (s.ground) groundMove(v, wish, moving, target, ACCEL, FRICTION, dt);
  else airMove(v, wish, moving, target, AIR_ACCEL, dt);

  if (!s.fly && s.dash !== 'dive') v[1] -= spec.gravity * (mods.gravity ?? 1) * dt;
  if (s.ground && v[1] < 0) v[1] = -0.5;
  v[1] = Math.max(v[1], -45);

  const oldY = s.p[1], fall = -v[1];
  capsule.radius = spec.radius; capsule.height = spec.height;
  const hit = world.moveCapsule(s.p, v, dt, capsule);
  s.ground = hit.ground;
  if (s.dash === 'charge' && hit.wall && -(hit.wall[0] * s.chargeDir[0] + hit.wall[2] * s.chargeDir[1]) > 0.75) {
    stopDash(s);
    v[0] = hit.wall[0] * 4; v[2] = hit.wall[2] * 4;
    emit('crash');
  }
  if (s.dash === 'dive' && (hit.ground || (hit.wall && -(hit.wall[0] * s.diveDir[0] + hit.wall[2] * s.diveDir[2]) > 0.6))) {
    stopDash(s);
    v[0] *= 0.15; v[2] *= 0.15;
    emit('slam');
  }
  applyLeash(s, mods.leash, dt);
  afterMove(s, world, dt, wasGround, oldY, fall, emit);

  s.eye += ((s.burrow > 0 ? BURROW_EYE : spec.eye * (s.crouch ? 0.7 : 1)) - s.eye) * damp(16, dt);
  s.roll += ((s.fly ? -clamp(input.right, -1, 1) * 0.16 : 0) - s.roll) * damp(6, dt);
  s.sprinting = s.ground && s.burrow <= 0 && moving === 1 && input.sprint && input.forward > 0;
  s.flags = (s.ground ? F.GROUND : 0) | (s.fly ? F.FLY : 0) | (s.crouch ? F.CROUCH : 0) | (s.sprinting ? F.SPRINT : 0) | (s.dash ? F.ABILITY : 0);
}
