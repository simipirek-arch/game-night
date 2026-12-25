// How the camera reacts to motion and blows: field of view by speed, strafe tilt, jolts of explosions, hits and landings.
import { angleDiff, clamp, damp } from './math.js';

const FAST = 13.5;          // m/s at which the wide view is complete
const MAX_FOV = 9;          // degrees
const TILT = 0.024;         // radians at full strafe speed
const STIFF = 210, DAMPING = 19;

export function createFeel() {
  const v = [0, 0, 0];
  const f = {
    /** Extra field of view in degrees and the turn of the camera in radians. */
    fov: 0, pitch: 0, yaw: 0, roll: 0, speed: 0,
    /** 0..1 how much of the shaking is wanted (setting "reduce camera shake"). */
    amount: 1,
    /** A blow that swings the camera and lets it spring back; values in radians per second. */
    kick(pitch, yaw, roll) { v[0] += pitch * f.amount; v[1] += yaw * f.amount; v[2] += roll * f.amount; },
    /** Explosion or hit from the direction (dx, dz) in the world, strength 0..1: the head is thrown away from it. */
    blast(dx, dz, viewYaw, strength) {
      const side = angleDiff(viewYaw, Math.atan2(-dx, -dz)), k = strength * 2.6;
      f.kick(Math.cos(side) * k * 0.8 + k * 0.35, Math.sin(side) * k * -0.35, Math.sin(side) * k);
    },
    /** body = {v, yaw}, walk = walking speed, extra = degrees added for slides, dashes and flying. */
    update(dt, body, walk, extra, onFoot) {
      const speed = onFoot ? Math.hypot(body.v[0], body.v[2]) : 0;
      const fast = clamp((speed - walk) / (FAST - walk), 0, 1);
      f.speed += (fast - f.speed) * damp(9, dt);
      const goal = (Math.sqrt(fast) * MAX_FOV + extra) * (0.35 + 0.65 * f.amount);
      f.fov += (goal - f.fov) * damp(goal > f.fov ? 13 : 8, dt);
      const side = onFoot ? body.v[0] * Math.cos(body.yaw) - body.v[2] * Math.sin(body.yaw) : 0;
      tilt += (-clamp(side / 7, -1, 1) * TILT * f.amount - tilt) * damp(10, dt);
      // Springs, in small steps so that a slow frame does not make them explode.
      for (let left = Math.min(dt, 0.1); left > 0; left -= 0.008) {
        const h = Math.min(left, 0.008);
        for (let i = 0; i < 3; i++) { v[i] += (-x[i] * STIFF - v[i] * DAMPING) * h; x[i] = clamp(x[i] + v[i] * h, -0.3, 0.3); }
      }
      f.pitch = x[0]; f.yaw = x[1]; f.roll = x[2] + tilt;
    },
    reset() { v.fill(0); x.fill(0); tilt = 0; },
  };
  const x = [0, 0, 0];
  let tilt = 0;
  return f;
}
