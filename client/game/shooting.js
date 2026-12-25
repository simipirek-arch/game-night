// Turns trigger pulls into rays: what was hit, tracers, impacts and the message for the server.
import { Vector3 } from 'three';
import { ANIMALS, F } from '../../shared/defs.js';
import { rayActor } from '../../shared/world.js';
import { rayTruck } from './truck.js';
import { spreadDir } from './weapons.js';
import { roundVec } from './math.js';

const RANGE = 350;
const TRACERS = 5; // per shot; pellets beyond this only leave impacts

export function createShooting({ world, actors, vehicle, fx, audio, viewModel, net }) {
  const end = [0, 0, 0], from = [0, 0, 0], muzzle = new Vector3();
  const near = [];

  /** First solid thing along the ray: world or truck. */
  function wallDistance(o, d, skipTruck) {
    const hit = world.raycast(o, d, RANGE);
    const dist = hit ? hit.dist : RANGE;
    const truck = skipTruck || vehicle.flipped ? Infinity : rayTruck(vehicle.view, o, d, dist);
    return { dist: Math.min(dist, truck), hit: truck < dist ? null : hit, truck: truck < dist };
  }

  /** Actors along the ray before the wall, nearest first. */
  function actorsAlong(o, d, limit) {
    near.length = 0;
    for (const a of actors.list.values()) {
      if (!a.visible || a.self || a.st !== 'alive' || a.flags & F.BURROW) continue;
      const dx = a.pos[0] - o[0], dy = a.pos[1] - o[1], dz = a.pos[2] - o[2];
      const along = dx * d[0] + dy * d[1] + dz * d[2];
      const off = dx * dx + dy * dy + dz * dz - along * along;
      if (off > 9 || along < -3) continue;
      const hit = rayActor(o, d, a.pos, a.spec, (a.flags & (F.CROUCH | F.SLIDE)) !== 0);
      if (hit && hit.dist < limit) near.push({ a, dist: hit.dist, part: hit.part });
    }
    return near.sort((x, y) => x.dist - y.dist);
  }

  function impact(o, d, wall) {
    for (let i = 0; i < 3; i++) end[i] = o[i] + d[i] * wall.dist;
    if (wall.hit) fx.impact(end, wall.hit.normal, wall.hit.tag === 'ground' ? world.map.groundType(end[0], end[2]) : wall.hit.tag ?? 'stone');
    else if (wall.truck) { from[0] = -d[0]; from[1] = -d[1]; from[2] = -d[2]; fx.impact(end, from, 'metal'); }
  }

  return {
    /**
     * Fires a hitscan weapon. Returns 'head', 'hit', 'tough' or null for the hit marker; predicted collects target ids.
     */
    hitscan(id, def, o, aim, spreadDeg, seated, predicted) {
      const dirs = [], hits = new Map();
      let best = null;
      viewModel.muzzle(muzzle);
      from[0] = muzzle.x; from[1] = muzzle.y; from[2] = muzzle.z;
      const start = [from[0], from[1], from[2]];
      for (let i = 0; i < def.pellets; i++) {
        const d = spreadDir(aim, spreadDeg);
        dirs.push(roundVec(d, 4));
        const wall = wallDistance(o, d, seated);
        const found = actorsAlong(o, d, wall.dist);
        let stop = wall.dist, blocked = false;
        for (const h of found) {
          const key = `${h.a.id}:${h.part}`;
          const entry = hits.get(key) ?? { id: h.a.id, part: h.part, n: 0 };
          entry.n++; hits.set(key, entry);
          predicted(h.a.id);
          for (let j = 0; j < 3; j++) end[j] = o[j] + d[j] * h.dist;
          if (h.a.flags & F.TOUGH) { from[0] = -d[0]; from[1] = -d[1]; from[2] = -d[2]; fx.impact(end, from, 'metal'); } else fx.blood(end);
          if (h.a.kind === 'animal' && ANIMALS[h.a.species].fly) fx.feathers(end);
          if (h.a.flags & F.TOUGH) best ??= 'tough'; else if (h.part === 'head') best = 'head'; else if (best !== 'head') best = 'hit';
          if (!def.pierce) { stop = h.dist; blocked = true; break; }
        }
        if (!blocked) {
          impact(o, d, wall);
          if (wall.truck) { const e = hits.get('truck') ?? { id: 'truck', part: 'body', n: 0 }; e.n++; hits.set('truck', e); }
        }
        if (i < TRACERS) for (let j = 0; j < 3; j++) end[j] = o[j] + d[j] * stop;
        if (i < TRACERS) fx.tracer(start, end, def.beam);
      }
      fx.muzzle(start, aim);
      net.send({ t: 'shoot', w: id, o: roundVec(o, 3), d: dirs, hits: [...hits.values()] });
      return best;
    },

    projectile(id, def, o, aim, spreadDeg) {
      viewModel.muzzle(muzzle);
      if (def.cat !== 'výbušniny') fx.muzzle([muzzle.x, muzzle.y, muzzle.z], aim);
      net.send({ t: 'shoot', w: id, o: roundVec(o, 3), d: [roundVec(spreadDir(aim, spreadDeg), 4)] });
    },

    /** Somebody else's shot: tracers from the drawn gun, impacts, sound. */
    remote(e, def) {
      const a = actors.get(e.id);
      for (let j = 0; j < 3; j++) from[j] = e.o[j];
      if (a?.visible) {
        actors.eye(a, from);
        const d = e.d[0];
        for (let j = 0; j < 3; j++) from[j] += d[j] * 0.8;
        from[1] -= 0.18;
      }
      const start = [from[0], from[1], from[2]];
      for (let i = 0; i < e.d.length; i++) {
        const d = e.d[i], wall = wallDistance(e.o, d, a?.seat != null);
        const found = actorsAlong(e.o, d, wall.dist).find((h) => h.a.id !== e.id);
        const dist = found && !def.pierce ? found.dist : wall.dist;
        if (dist === wall.dist) impact(e.o, d, wall);
        for (let j = 0; j < 3; j++) end[j] = e.o[j] + d[j] * dist;
        if (i < TRACERS) fx.tracer(start, end, def.beam);
      }
      if (!def.silent) fx.muzzle(start, e.d[0]);
      actors.trigger(e.id, 'shoot');
      audio.play(`shot_${e.w}`, { pos: start, vol: def.silent ? 0.35 : 1 });
    },
  };
}
