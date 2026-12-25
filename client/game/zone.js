// Big maps on the client: the hunting ground of the round (R.zone), names of the districts and the burrows of the animals.
import { BURROW } from '../../shared/defs.js';
import { districtAt, zoneView } from '../../shared/maps/zone.js';
import { angleDiff } from './math.js';

const PICK = 0.6; // radians from the view in which a burrow can be picked
const FAR = 40;   // a burrow nearer than this is picked only when nothing else is in view

/** map = the map of this match, changed by sync(): map.shop, map.truck and map.spawns are always those of the zone. */
export function createZone(map) {
  const whole = { ...map, shop: { ...map.shop } }, list = map.burrows ?? [], marks = [];
  let current = null, ready = 0, name = null;
  return {
    get zone() { return current; },
    /** Call it with every new R. Returns the zone when it is another one than before, else null. */
    sync(R) {
      const z = R.zone ?? null;
      if (!z || z.i === current?.i) return null;
      current = z;
      const view = zoneView(whole, z.i);
      Object.assign(map.shop, view.shop); // in place: others keep a reference to it
      map.truck = view.truck;
      map.spawns = view.spawns;
      return z;
    },
    /** Name of the district the player has just entered, once, else null. */
    entered(p) {
      const d = districtAt(map, p[0], p[2])?.name ?? null;
      if (!d || d === name) return null;
      name = d;
      return d;
    },
    /** Entrance the player stands at, or -1. */
    at(p) { return list.findIndex((b) => Math.hypot(b.x - p[0], b.z - p[2]) < BURROW.reach && Math.abs(map.heightAt(b.x, b.z) - p[1]) < 2); },
    /** Where the way under the ground leads when one looks this way: {i, name, dist} or null. */
    pick(from, p, yaw) {
      let best = null, score = Infinity;
      list.forEach((b, i) => {
        if (i === from) return;
        const x = b.x - p[0], z = b.z - p[2], dist = Math.hypot(x, z), off = Math.abs(angleDiff(yaw, Math.atan2(-x, -z)));
        const s = off * 100 + dist * 0.12 + (dist < FAR ? 30 : 0);
        if (off < PICK && s < score) { score = s; best = { i, name: b.name, dist }; }
      });
      return best;
    },
    started(now) { ready = now + BURROW.cooldown * 1000; },
    /** Seconds until the next journey. */
    wait: (now) => Math.max(0, (ready - now) / 1000),
    /** For the compass of an animal: the entrances within `max` metres. */
    burrows(p, max = 80) {
      marks.length = 0;
      for (const b of list) if (Math.hypot(b.x - p[0], b.z - p[2]) < max) marks.push(b);
      return marks;
    },
  };
}
