// States that hunters' special weapons leave on an enemy (in a free-for-all also on another hunter): fire (flamethrower) and a net. Data in WEAPONS[x].burn and proj.root.
import { rv } from './protocol.js';
import { centre, isAlive, isBurrowed, isFoe } from './actors.js';
import { damage } from './combat.js';

const BURN_TICK = 0.5;      // seconds between two bites of the fire
const ROOT_AGAIN = 2;       // seconds after a net in which the next one does not hold
const BOSS_ROOT = 0.5;      // share of the time a net holds the boss
const REMIND = 1000;        // ms between two `burn` events while the flame stays on

export const freshEffects = () => ({ burn: null, rootUntil: 0, rootAgain: 0, slowUntil: 0, slowK: 1 });
export const isRooted = (g, a) => g.now < (a.rootUntil ?? 0);
const inWater = (g, a) => g.map.waterLevel !== null && a.pos[1] < g.map.waterLevel - 0.15;

export function ignite(g, a, by, w, { dps, time }) {
  if (!isFoe(g, by, a) || !isAlive(a) || isBurrowed(a) || inWater(g, a) || g.mode.damageScale(g, by, a, w, 'burn') <= 0) return;
  const old = a.burn;
  a.burn = { by, w, dps, until: g.now + time * 1000, next: old?.next ?? g.now + BURN_TICK * 1000, told: old?.told ?? -1e9 };
  if (g.now - a.burn.told < REMIND) return;
  a.burn.told = g.now;
  g.emit({ t: 'burn', id: a.id, time });
}
export function putOut(g, a) {
  if (!a.burn) return;
  a.burn = null;
  g.emit({ t: 'burn', id: a.id, time: 0 });
}
/** Returns whether it holds. k = 'trap' for the jaws of a bear trap, else a net. */
export function root(g, a, time, k = undefined) {
  if (a.seat != null || !isAlive(a) || isBurrowed(a) || g.now < (a.rootAgain ?? 0)) return false;
  const t = a.boss ? time * BOSS_ROOT : time;
  a.rootUntil = g.now + t * 1000;
  a.rootAgain = a.rootUntil + ROOT_AGAIN * 1000;
  a.moveHit = null; // stops a charge or a dive
  a.vel[0] = a.vel[2] = 0;
  g.emit({ t: 'root', id: a.id, time: t, p: rv(centre(a)), k });
  return true;
}
/** `slow` for a hunter; bots have no client that would obey the event. */
export function slow(g, h, time, k) {
  h.slowUntil = g.now + time * 1000; h.slowK = k;
  g.emit({ t: 'slow', id: h.id, time, k });
}
/** Death, respawn, the end of a round. */
export function endEffects(g, a) { putOut(g, a); Object.assign(a, freshEffects()); }

export function stepEffects(g) {
  g.eachActor((a) => {
    const b = a.burn;
    if (!b) return;
    if (!isAlive(a) || isBurrowed(a) || inWater(g, a)) { putOut(g, a); return; }
    if (g.now >= b.next) {
      b.next += BURN_TICK * 1000;
      damage(g, a, b.dps * BURN_TICK, { by: b.by, w: b.w, part: 'burn', p: centre(a) });
    }
    if (a.burn && g.now >= b.until) a.burn = null; // clients count the time themselves
  });
}
