// Small animation helpers shared by all models. No allocation.
import * as THREE from 'three';

export const { clamp, lerp, smoothstep } = THREE.MathUtils;
export const damp = (from, to, rate, dt) => to + (from - to) * Math.exp(-rate * dt);
/** 0 -> 1 -> 0 over t in 0..1, reaching the top at `peak`. */
export const pulse = (t, peak = 0.35) => (t <= 0 || t >= 1 ? 0 : t < peak ? smoothstep(t, 0, peak) : 1 - smoothstep(t, peak, 1));
/** Holds 1 between a and b with soft edges of width e. */
export const plateau = (t, a, b, e = 0.1) => smoothstep(t, a, a + e) * (1 - smoothstep(t, b - e, b));

/** Shows or hides everything attached to a bone. */
export const setShown = (bone, shown) => bone.scale.setScalar(shown ? 1 : 1e-4);

/** Named one-shot timers. `get(name)` is the progress 0..1, or 0 when idle. */
export class Timers {
  #active = new Map();
  start(name, duration) {
    const timer = this.#active.get(name) ?? { time: 0, duration: 1 };
    timer.time = 1e-6; timer.duration = duration;
    this.#active.set(name, timer);
  }
  stop(name) { const timer = this.#active.get(name); if (timer) timer.time = 0; }
  get(name) { const timer = this.#active.get(name); return timer ? timer.time / timer.duration : 0; }
  update(dt) {
    for (const timer of this.#active.values()) {
      if (timer.time > 0) { timer.time += dt; if (timer.time >= timer.duration) timer.time = 0; }
    }
  }
}

const _dir = new THREE.Vector3(), _pole = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _upperDir = new THREE.Vector3(), _basis = new THREE.Matrix4(), _q = new THREE.Quaternion();

function orient(out, axisX, down) {
  _y.copy(down).negate();
  _z.crossVectors(axisX, _y);
  return out.setFromRotationMatrix(_basis.makeBasis(axisX, _y, _z));
}

/**
 * Two-bone inverse kinematics. Both bones extend along their local -Y; `lower` sits at the end of `upper`.
 * target and pole (the bending direction) are in the space of the upper bone's parent.
 */
export function solveLimb(upper, lower, l1, l2, target, pole) {
  _dir.copy(target).sub(upper.position);
  const dist = clamp(_dir.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.002);
  _dir.normalize();
  _pole.copy(pole).addScaledVector(_dir, -pole.dot(_dir)).normalize();
  _x.crossVectors(_dir, _pole);
  const cos = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  _upperDir.copy(_dir).multiplyScalar(cos).addScaledVector(_pole, Math.sqrt(1 - cos * cos));
  orient(upper.quaternion, _x, _upperDir);
  _dir.multiplyScalar(dist).addScaledVector(_upperDir, -l1).normalize();
  orient(_q, _x, _dir);
  lower.quaternion.copy(upper.quaternion).invert().multiply(_q);
}

const _down = new THREE.Vector3(0, -1, 0);
/** The same for soft limbs: the bones never twist around their own length, so the skin does not wring. */
export function solveSoftLimb(upper, lower, l1, l2, target, pole) {
  _dir.copy(target).sub(upper.position);
  const dist = clamp(_dir.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.002);
  _dir.normalize();
  _pole.copy(pole).addScaledVector(_dir, -pole.dot(_dir)).normalize();
  const cos = clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  _upperDir.copy(_dir).multiplyScalar(cos).addScaledVector(_pole, Math.sqrt(1 - cos * cos));
  upper.quaternion.setFromUnitVectors(_down, _upperDir);
  _dir.multiplyScalar(dist).addScaledVector(_upperDir, -l1).normalize();
  _dir.applyQuaternion(_q.copy(upper.quaternion).invert());
  lower.quaternion.setFromUnitVectors(_down, _dir);
}
