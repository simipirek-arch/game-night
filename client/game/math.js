// Small math helpers shared by the game modules. No DOM, no three.js.

export const DEG = Math.PI / 180;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, k) => a + (b - a) * k;
/** Frame-rate independent smoothing factor. */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

/** Shortest signed difference b - a between two angles. */
export function angleDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
export const lerpAngle = (a, b, k) => a + angleDiff(a, b) * k;

/** Moves v towards target by at most step. */
export function approach(v, target, step) {
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}

/** Unit vector of a look direction, written to out. */
export function lookDir(yaw, pitch, out) {
  const c = Math.cos(pitch);
  out[0] = -Math.sin(yaw) * c; out[1] = Math.sin(pitch); out[2] = -Math.cos(yaw) * c;
  return out;
}

export const round = (v, digits = 2) => { const k = 10 ** digits; return Math.round(v * k) / k; };
export const roundVec = (v, digits = 2) => [round(v[0], digits), round(v[1], digits), round(v[2], digits)];

/** Rotates local vector l by a pose {yaw, pitch, roll} (order YXZ, as three.js cameras use) into out. */
export function rotateByPose(pose, l, out) {
  const cz = Math.cos(pose.roll), sz = Math.sin(pose.roll);
  const cx = Math.cos(pose.pitch), sx = Math.sin(pose.pitch);
  const cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw);
  const x1 = l[0] * cz - l[1] * sz, y1 = l[0] * sz + l[1] * cz;
  const y2 = y1 * cx - l[2] * sx, z2 = y1 * sx + l[2] * cx;
  out[0] = x1 * cy + z2 * sy; out[1] = y2; out[2] = -x1 * sy + z2 * cy;
  return out;
}

/** Inverse of rotateByPose. */
export function unrotateByPose(pose, w, out) {
  const cz = Math.cos(pose.roll), sz = Math.sin(pose.roll);
  const cx = Math.cos(pose.pitch), sx = Math.sin(pose.pitch);
  const cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw);
  const x1 = w[0] * cy - w[2] * sy, z1 = w[0] * sy + w[2] * cy;
  const y2 = w[1] * cx + z1 * sx, z2 = -w[1] * sx + z1 * cx;
  out[0] = x1 * cz + y2 * sz; out[1] = -x1 * sz + y2 * cz; out[2] = z2;
  return out;
}
