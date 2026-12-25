// Third abilities of the animals (key E). The movement part of a dive or a burrow runs on the client.
import { ANIMALS, F } from '../shared/defs.js';
import { rv } from './protocol.js';
import { isAlive, isBurrowed, isFoe, isHunter } from './actors.js';
import { damage, push } from './combat.js';
import { kickCarcass } from './carcasses.js';
import { rally } from './ai.js';
import { closestOnTruck, damageTruck } from './truck.js';

const EARLY = 400;      // ms a use may come before the cooldown is over: packets travel unevenly
const DIVE_SLACK = 0.6; // seconds in which `atkhit` is still accepted after a dive
const QUAKE_HEIGHT = 2.5;

/** Flags that only the server sets. */
export const specialFlags = (p) => (p.special?.type === 'burrow' || p.travel ? F.BURROW : p.special?.type === 'tough' ? F.TOUGH : 0);

/** `atk {k:'special'}`. A burrowed rabbit comes out with it. A refused use is answered with `specialend`. */
export function useSpecial(g, p) {
  if (p.travel) return;
  if (isBurrowed(p)) { endSpecial(g, p); return; }
  const sp = ANIMALS[p.species].special, { phase } = g.match, onGround = (p.flags & F.GROUND) !== 0;
  const wrongPlace = sp.type === 'dive' ? onGround : sp.type === 'burrow' && !onGround;
  if (wrongPlace || p.special || (phase !== 'prep' && phase !== 'live') || g.now - (p.fire.special ?? -1e9) < sp.cooldown * 1000 - EARLY) {
    g.io.send(p, { t: 'ev', l: [{ t: 'specialend', id: p.id }] });
    return;
  }
  p.fire.special = g.now;
  g.emit({ t: 'atk', id: p.id, k: 'special' });
  if (sp.type === 'dive') p.moveHit = { type: 'dive', until: g.now + (sp.time + DIVE_SLACK) * 1000, ids: new Set() };
  else if (sp.type === 'howl') howl(g, p, sp);
  else p.special = { type: sp.type, until: g.now + (sp.windup ?? sp.time) * 1000 };
}

/** Also called on death, respawn, a change of species, a lost connection and at the end of a round. */
export function endSpecial(g, p) {
  if (!p.special) return;
  p.special = null;
  g.emit({ t: 'specialend', id: p.id });
}

export function stepSpecials(g) {
  for (const p of g.players.values()) {
    if (!p.special || g.now < p.special.until) continue;
    const { type } = p.special;
    endSpecial(g, p);
    if (type === 'quake' && isAlive(p)) quake(g, p, ANIMALS.bear.special);
  }
}

function howl(g, p, sp) {
  const near = [...g.players.values()].filter((a) => !isFoe(g, p, a) && !isHunter(a) && isAlive(a) && Math.hypot(a.pos[0] - p.pos[0], a.pos[2] - p.pos[2]) <= sp.radius);
  g.emit({ t: 'howl', id: p.id, fast: near.map((a) => a.id), time: sp.time });
  rally(g, p);
}

export function quake(g, p, sp) {
  g.emit({ t: 'quake', id: p.id, p: rv(p.pos), r: sp.radius });
  if (g.match.phase !== 'live') return;
  const away = (q, k) => { const x = q[0] - p.pos[0], z = q[2] - p.pos[2], l = Math.hypot(x, z) || 1; return [x / l * k, z / l * k]; };
  const inside = (q) => Math.hypot(q[0] - p.pos[0], q[2] - p.pos[2]) <= sp.radius && Math.abs(q[1] - p.pos[1]) <= QUAKE_HEIGHT;
  for (const h of g.players.values()) { // the truck shields its crew
    if (!isFoe(g, p, h) || !isAlive(h) || h.seat !== null || !inside(h.pos)) continue;
    const [x, z] = away(h.pos, sp.force);
    push(g, h, [x, sp.lift, z]);
    damage(g, h, sp.dmg, { by: p, w: 'quake', p: [h.pos[0], h.pos[1] + 0.6, h.pos[2]] });
  }
  for (const c of g.carcasses.values()) if (c.where === 'ground' && inside(c.pos)) kickCarcass(g, c, [0, sp.lift * 0.7, 0], p);
  if (inside(closestOnTruck(g.truck, p.pos))) {
    const [x, z] = away(g.truck.pos, 2);
    damageTruck(g, sp.truckDmg, p, [x, sp.truckLift, z]);
  }
}
