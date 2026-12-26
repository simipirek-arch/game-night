// What the modes share: phases, coming (back) to life, assists and the choice of a spawn.
import { ANIMALS, REPLAY_PAUSE } from '../../shared/defs.js';
import { isAlive } from '../actors.js';
import { endArms } from '../arms.js';
import { stopEating } from '../carcasses.js';
import { refillAmmo, maxHpOf } from '../economy.js';
import { endEffects } from '../effects.js';
import { cancelHold } from '../holds.js';
import { resetGadgets } from '../gadgets.js';
import { endSpecial } from '../specials.js';
import { stopTravel } from '../burrows.js';

export const DROP_GRACE = 10_000; // ms in which a lost connection does not decide anything
export const byRole = (g, role) => [...g.players.values()].filter((p) => p.role === role);
export const around = (g, p) => p.online || g.now - p.goneAt < DROP_GRACE;

/** extra = more fields of the match; `wiped`: the last kill ended the hunt. What was worth seeing is shown again in the pause after it. */
export function setPhase(g, phase, seconds, { wiped = false, ...extra } = {}) {
  const moment = g.stats?.phase(phase, wiped), more = moment && (phase === 'roundEnd' || phase === 'matchEnd') ? REPLAY_PAUSE : 0;
  Object.assign(g.match, { phase, endsAt: g.now + (seconds + more) * 1000, reason: undefined, winner: undefined, moment }, extra);
  if (phase === 'prep') resetGadgets(g);
  g.dirtyR = true;
}

/** Ends everything a player is in the middle of. */
export function settle(g, p) { cancelHold(g, p); stopTravel(p); stopEating(g, p); endSpecial(g, p); endArms(g, p); endEffects(g, p); }

export function revive(g, p, maxHp) {
  endSpecial(g, p);
  endArms(g, p);
  endEffects(g, p);
  stopTravel(p);
  p.hurtBy.clear();
  p.spawnedAt = g.now;
  Object.assign(p, { st: 'alive', maxHp, hp: maxHp, downUntil: null, respawnAt: null, downedBy: null, moveHit: null, fire: {} });
  g.dirtyR = true;
}
/** Hunter number i appears at the shop. */
export function spawnHunter(g, p, i) {
  const list = g.map.spawns.hunters, s = list[i % list.length];
  p.lives = 1;
  refillAmmo(p);
  revive(g, p, maxHpOf(p));
  g.placeAt(p, s);
}
export function spawnAnimalAt(g, p, spot) {
  p.species = p.nextSpecies;
  revive(g, p, ANIMALS[p.species].hp);
  g.placeAt(p, spot);
}

/** Distance from a spot to the nearest of the actors, at most max. */
export const nearest = (s, list, max = 80) => list.reduce((d, a) => Math.min(d, Math.hypot(a.pos[0] - s.x, a.pos[2] - s.z)), max);
/** A random spot among those farthest from the living in `from`. */
export function farSpot(g, spots, from, spread = 25) {
  const live = from.filter(isAlive);
  let best = spots[0], score = -Infinity;
  for (const s of spots) { const v = nearest(s, live) + g.random() * spread; if (v > score) { score = v; best = s; } }
  return best;
}

/** Everybody but the killer who hurt a in the last `time` seconds: a point in the table and pay(p) money. Returns their ids or undefined. */
export function assists(g, a, killer, time, pay) {
  const helped = [];
  for (const [id, at] of a.hurtBy) {
    const p = g.players.get(id);
    if (!p || p === killer || p === a || g.now - at > time * 1000 || g.mode.foes === undefined && p.role === a.role) continue;
    p.assists++;
    p.money += pay(p);
    helped.push(id);
  }
  a.hurtBy.clear();
  return helped.length ? helped : undefined;
}
