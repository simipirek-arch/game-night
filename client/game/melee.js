// What a blow hits, judged on this client in the frame of the contact. The server decides about damage with the same cone.
import { ANIMALS, F, HUNTER, TRUCK } from '../../shared/defs.js';
import { DEG } from './math.js';
import { rayTruck, toTruckLocal, truckPoint } from './truck.js';

const SLACK = 0.45; // a little less than the server gives, so that a shown hit is a hit

export function createMelee({ world, actors, vehicle }) {
  const v = [0, 0, 0], local = [0, 0, 0], point = [0, 0, 0], centre = [0, 0, 0];
  const found = [];

  /** Fills v with the way from the eye to a body part at the eye's height; returns the distance or Infinity. */
  function reach(eye, d, p, low, high, range, cos) {
    v[0] = p[0] - eye[0]; v[1] = Math.max(low, Math.min(high, eye[1])) - eye[1]; v[2] = p[2] - eye[2];
    const l = Math.hypot(v[0], v[1], v[2]);
    if (l > range) return Infinity;
    return l < 0.7 || (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l >= cos ? l : Infinity;
  }

  return {
    /**
     * Everything a blow touches: [{id, kind: 'hunter'|'animal'|'truck'|'wall', dist, p, a?, normal?, tag?}], nearest first.
     * The list and its points are reused by the next call. who(a) filters actors.
     */
    contacts(eye, d, range, coneDeg, who = () => true) {
      const cos = Math.cos(coneDeg * DEG);
      found.length = 0;
      for (const a of actors.list.values()) {
        if (!a.visible || a.self || a.st !== 'alive' || a.flags & F.BURROW || !who(a)) continue;
        const spec = a.kind === 'hunter' ? HUNTER : ANIMALS[a.species];
        const height = a.kind === 'hunter' && a.flags & (F.CROUCH | F.SLIDE) ? HUNTER.crouchHeight : spec.height;
        const l = reach(eye, d, a.pos, a.pos[1], a.pos[1] + height, range + spec.radius + SLACK, cos);
        if (l === Infinity) continue;
        centre[0] = a.pos[0]; centre[1] = a.pos[1] + height / 2; centre[2] = a.pos[2];
        if (world.blocked(eye, centre)) continue;
        const k = Math.max(0, l - spec.radius * 0.8) / (l || 1);
        found.push({ id: a.id, kind: a.kind, a, dist: l, p: [eye[0] + v[0] * k, eye[1] + v[1] * k, eye[2] + v[2] * k] });
      }
      if (vehicle.ready) {
        toTruckLocal(vehicle.view, eye, local);
        local[0] = Math.max(-TRUCK.width / 2, Math.min(TRUCK.width / 2, local[0]));
        local[1] = Math.max(0.4, Math.min(1.2, local[1]));
        local[2] = Math.max(-TRUCK.length / 2, Math.min(TRUCK.length / 2, local[2]));
        truckPoint(vehicle.view, local, point);
        const l = reach(eye, d, point, point[1], point[1], range + SLACK, Math.cos((coneDeg + 15) * DEG));
        if (l < Infinity) {
          const t = rayTruck(vehicle.view, eye, d, range + 1), p = [0, 0, 0];
          for (let i = 0; i < 3; i++) p[i] = t < Infinity ? eye[i] + d[i] * t : point[i];
          found.push({ id: 'truck', kind: 'truck', dist: l, p });
        }
      }
      if (!found.length) {
        const wall = world.raycast(eye, d, range);
        if (wall) found.push({ id: null, kind: 'wall', dist: wall.dist, p: wall.point, normal: wall.normal, tag: wall.tag });
      }
      return found.sort((a, b) => a.dist - b.dist);
    },
  };
}
