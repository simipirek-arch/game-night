// Big maps (map.districts): every round is hunted in one district. `g.map` is this match's own view of the shared map: its shop, truck and spawns are those
// of the zone, so the rest of the server needs not know about districts. Without districts g.zone is null and everything is as it was on the small maps.
import { zoneView, inZone } from '../shared/maps/zone.js';
import { isAlive, isPrey } from './actors.js';
import { navOf, truckNavOf } from './nav.js';

const RESPAWN = [45, 100];   // metres from the nearest hunter in which animals come back
const HIDDEN = 110;          // a hunter farther away does not matter for being out of sight
export const WILD_LIFE = [40, 110], WILD_GONE = 170; // metres from a hunter: where wildlife appears, and where it is taken away

/** Order of the districts for this match: the core first, then the others at random. Both halves use the same one. */
export function initZones(g) {
  const { districts } = g.world.map;
  g.zone = null;
  g.halves = {};
  if (!districts) return;
  g.map = Object.create(g.world.map);
  const rest = districts.map((_, i) => i).slice(1);
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(g.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  g.zoneOrder = [0, ...rest];
}
/** Moves the hunt to the n-th zone of the match (0 = first). Returns whether it is another one than before. */
export function useZone(g, n) {
  if (!g.zoneOrder) return false;
  const i = g.zoneOrder[n % g.zoneOrder.length], { id, name, x, z, r } = g.world.map.districts[i], before = g.zone?.i;
  g.zone = { i, id, name, x, z, r };
  if (before === i) return false;
  Object.assign(g.map, zoneView(g.world.map, i));
  g.dirtyR = true;
  return true;
}
/** 1 inside of the zone (and on small maps), a half outside. */
export const shareAt = (g, pos) => (inZone(g.zone, pos[0], pos[2]) ? 1 : 0.5);
/** Points for something worth n; the halves of a team (key) are saved until they make a whole one. */
export function pointsFor(g, key, n, share) {
  if (share === 1) return n;
  const sum = (g.halves[key] ?? 0) + n * share, whole = Math.floor(sum);
  g.halves[key] = sum - whole;
  return whole;
}

const nearestOf = (list, x, z) => list.reduce((d, p) => Math.min(d, Math.hypot(p.pos[0] - x, p.pos[2] - z)), Infinity);
/** Would one of them see an animal standing at (x, z)? */
export function seenBy(g, list, x, z) {
  const to = [x, g.map.heightAt(x, z) + 0.8, z];
  return list.some((p) => Math.hypot(p.pos[0] - x, p.pos[2] - z) < HIDDEN && !g.world.blocked([p.pos[0], p.pos[1] + 1.6, p.pos[2]], to));
}
/**
 * A place 45-100 m from the nearest of `from`, out of their sight, in the zone or next to it. Null on small maps and when there is nobody to hide from.
 * [min, max] can be given. When everything is watched or too near, the best of the rest.
 */
export function hiddenSpot(g, from, [min, max] = RESPAWN, pool = null) {
  const live = from.filter(isAlive);
  if (!g.zone || !live.length) return null;
  const all = pool ?? [...g.world.map.spawns.animals, ...g.world.map.burrows ?? []], list = [];
  for (const s of all) {
    const d = nearestOf(live, s.x, s.z), out = Math.max(0, Math.hypot(s.x - g.zone.x, s.z - g.zone.z) - g.zone.r);
    list.push([s, (d < min ? (min - d) * 6 : d > max ? (d - max) * 2 : 0) + Math.max(0, out - 15) * 1.5 + g.random() * 30]);
  }
  list.sort((a, b) => a[1] - b[1]);
  const spot = list.slice(0, 10).find(([s]) => !seenBy(g, live, s.x, s.z)) ?? list[0];
  return spot && { x: spot[0].x, z: spot[0].z, yaw: spot[0].yaw ?? g.random() * Math.PI * 2 };
}
/** Where an animal of the wildlife appears during the hunt: out of sight, 40-110 m from a hunter, near `mate` when he is given. */
export function wildSpot(g, mate = null) {
  const prey = [...g.players.values()].filter((p) => isPrey(g, p) && isAlive(p)), { wildlife } = g.world.map.spawns, [min, max] = WILD_LIFE;
  if (!prey.length) return g.map.spawns.wildlife[Math.floor(g.random() * g.map.spawns.wildlife.length)];
  const fits = (x, z) => { const d = nearestOf(prey, x, z); return d >= min && d <= max; };
  const list = wildlife.filter((s) => fits(s.x, s.z)).map((s) => [s, g.random() * 40 + (mate ? Math.hypot(mate.pos[0] - s.x, mate.pos[2] - s.z) : 0)]).sort((a, b) => a[1] - b[1]);
  const spot = list.slice(0, 8).find(([s]) => !seenBy(g, prey, s.x, s.z));
  if (spot) return spot[0];
  // Between two districts there may be no spawn: any place one can stand in will do.
  const nav = navOf(g.world), lim = g.map.half - 12, c = (v) => Math.max(-lim, Math.min(lim, v));
  for (let i = 0; i < 8; i++) {
    const p = prey[Math.floor(g.random() * prey.length)], a = g.random() * Math.PI * 2, r = 50 + g.random() * 45, at = nav.standable(c(p.pos[0] + Math.sin(a) * r), c(p.pos[2] + Math.cos(a) * r));
    if (at && fits(at[0], at[1]) && !seenBy(g, prey, at[0], at[1])) return { x: at[0], z: at[1] };
  }
  return list[0]?.[0] ?? g.map.spawns.wildlife[Math.floor(g.random() * g.map.spawns.wildlife.length)];
}
/** The grids of the zone are looked at bit by bit, so that no search has to do it all at once: mostly in the breaks, when little else happens. */
export function warmGrids(g) {
  if (!g.zone || g.warm === g.zone.i || g.match.phase === 'live' && g.tick % 4) return;
  const foot = g.cold === 0;
  if (!(foot ? navOf(g.world) : truckNavOf(g.world)).warm(g.zone.x, g.zone.z, g.zone.r + 30)) { g.cold++; if (g.cold > 1) { g.warm = g.zone.i; g.cold = 0; } }
}
