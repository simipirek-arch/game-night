// The network of burrows on big maps: an animal at one entrance picks another (`act {a:'burrow', to}`), is under the ground for BURROW.time and comes out there.
// Hunters see dust at both ends: event `burrow {id, from, to, time}` when it goes in, `spawn` and `unburrow {id, at}` when it is there.
import { BURROW } from '../shared/defs.js';
import { isAlive, isHunter } from './actors.js';
import { endArms } from './arms.js';
import { isRooted } from './effects.js';
import { endSpecial } from './specials.js';

export const burrowAt = (g, pos, reach = BURROW.reach) => (g.map.burrows ?? []).findIndex((b) => Math.hypot(b.x - pos[0], b.z - pos[2]) <= reach && Math.abs(g.map.heightAt(b.x, b.z) - pos[1]) < 2.5);

export function onBurrow(g, p, to) {
  const list = g.map.burrows, { phase } = g.match, from = list ? burrowAt(g, p.pos, BURROW.reach + 0.8) : -1;
  if (from < 0 || !Number.isInteger(to) || !list[to] || to === from || isHunter(p) || !isAlive(p) || p.seat !== null || p.travel || (phase !== 'live' && phase !== 'prep')) return;
  if (p.carry !== null || isRooted(g, p) || g.now < p.burrowAt - 300) return;
  endSpecial(g, p);
  endArms(g, p);
  p.travel = { from, to, until: g.now + BURROW.time * 1000 };
  p.burrowAt = g.now + BURROW.cooldown * 1000;
  p.vel = [0, 0, 0];
  g.emit({ t: 'burrow', id: p.id, from, to, time: BURROW.time });
}
export const stopTravel = (p) => { p.travel = null; };

export function stepBurrows(g) {
  if (!g.map.burrows) return;
  for (const p of g.players.values()) {
    if (!p.travel || g.now < p.travel.until) continue;
    const { to } = p.travel, { x, z } = g.map.burrows[to];
    p.travel = null;
    if (!isAlive(p)) continue;
    g.placeAt(p, { x, z, yaw: Math.atan2(x - (g.zone?.x ?? 0), z - (g.zone?.z ?? 0)) });
    g.emit({ t: 'unburrow', id: p.id, at: to });
  }
}
