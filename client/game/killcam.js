// Two and a half seconds that show who did it: from the place of death the view turns to the killer and circles him.
import { angleDiff, clamp, damp, lerp } from './math.js';

const TIME = 2.5, TURN = 0.55; // seconds: whole length, looking from the place of death

export function createKillcam({ ui, rig, actors, vehicle, world }) {
  let left = 0, id = null, yaw = 0, pitch = 0, spin = 0;
  const eye = [0, 0, 0], at = [0, 0, 0], from = [0, 0, 0], d = [0, 0, 0];

  function where(out) {
    if (id === 'truck') { const p = vehicle.view.p; out[0] = p[0]; out[1] = p[1] + 1.3; out[2] = p[2]; return true; }
    const a = actors.get(id);
    if (!a || !a.visible) return false;
    actors.eye(a, out);
    return true;
  }

  return {
    get active() { return left > 0; },
    /** by = id of the killer, info = {name, weapon, hp} for the overlay, view = {eye, yaw, pitch} at the moment of death. */
    start(by, info, view) {
      id = by;
      if (!where(at)) { id = null; return false; }
      left = TIME; yaw = view.yaw; pitch = view.pitch; spin = 0;
      for (let i = 0; i < 3; i++) eye[i] = view.eye[i];
      ui.killcam?.(info);
      return true;
    },
    stop() { if (left <= 0) return; left = 0; ui.killcam?.(null); },
    /** Places the camera. Returns false when it is over or the killer is gone. */
    update(dt, shake) {
      if (left <= 0) return false;
      left -= dt;
      if (left <= 0 || !where(from)) { left = 0; ui.killcam?.(null); return false; }
      const k = damp(16, dt);
      for (let i = 0; i < 3; i++) at[i] += (from[i] - at[i]) * k;
      const t = TIME - left;
      const dx = at[0] - eye[0], dy = at[1] - eye[1], dz = at[2] - eye[2], flat = Math.hypot(dx, dz) || 1;
      if (t < TURN) {
        const turn = damp(11, dt);
        yaw += angleDiff(yaw, Math.atan2(-dx, -dz)) * turn;
        pitch += (Math.atan2(dy, flat) - pitch) * turn;
        rig.firstPerson(eye, yaw, pitch, 0.12, shake);
        return true;
      }
      // Fly over to the killer and look at him from the front.
      if (!spin) spin = Math.atan2(-dx, -dz);
      spin += dt * 0.35;
      const fly = clamp((t - TURN) / 0.45, 0, 1), ease = fly * fly * (3 - 2 * fly), back = id === 'truck' ? 7 : 3.4;
      d[0] = Math.sin(spin); d[1] = 0.22; d[2] = Math.cos(spin); // from the killer back to where he struck from
      const l = Math.hypot(d[0], d[1], d[2]);
      for (let i = 0; i < 3; i++) d[i] /= l;
      const wall = world.raycast(at, d, back + 0.3), reach = wall ? Math.max(0.8, wall.dist - 0.3) : back;
      for (let i = 0; i < 3; i++) from[i] = lerp(eye[i], at[i] + d[i] * reach, ease);
      const x = at[0] - from[0], y = at[1] - 0.15 - from[1], z = at[2] - from[2];
      rig.firstPerson(from, Math.atan2(-x, -z), Math.atan2(y, Math.hypot(x, z) || 0.01), 0, shake);
      return true;
    },
  };
}
