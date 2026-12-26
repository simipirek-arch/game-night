// "Hold F" actions: reviving a mate, righting the truck and opening a crate from the sky. The server measures the time.
import { AIRDROP, HUNTER, TRUCK } from '../shared/defs.js';
import { r2 } from './protocol.js';
import { dist, isAlive, isHunter } from './actors.js';
import { dropToOpen, openDrop } from './events.js';
import { canUnstick, moveToOpenSpot, rightTruck } from './truck.js';

const REVIVE_RANGE = 3;
const RIGHT_RANGE = 5;

const KINDS = {
  revive: {
    time: HUNTER.reviveTime,
    byId: true,
    target: (g, p, id) => { const t = g.players.get(id); return t && t !== p && t.st === 'down' && t.online && dist(t.pos, p.pos) <= REVIVE_RANGE ? t : null; },
    done(g, p, t) {
      Object.assign(t, { st: 'alive', hp: HUNTER.reviveHp, downUntil: null, downedBy: null, hurtAt: g.now });
      g.emit({ t: 'revive', id: t.id, by: p.id });
      g.mode.onRevive?.(g, t, p);
      g.dirtyR = true;
    },
  },
  right: {
    time: TRUCK.rightTime,
    target: (g, p) => (g.truck.flipped && dist(g.truck.pos, p.pos) <= RIGHT_RANGE ? g.truck : null),
    done: (g) => rightTruck(g),
  },
  /** Truck wedged somewhere: from the wheel or next to it, once it has stood still for a while. */
  unstick: {
    time: TRUCK.rightTime,
    seated: true,
    target: (g, p) => (canUnstick(g) && (p.seat === 0 || dist(g.truck.pos, p.pos) <= RIGHT_RANGE) ? g.truck : null),
    done: (g) => moveToOpenSpot(g),
  },
  /** For animals too, and for both sides at once: the first one has it. */
  crate: { time: AIRDROP.hold, any: true, byId: true, target: (g, p, id) => dropToOpen(g, p, id), done: (g, p, d) => openDrop(g, p, d) },
};

export function onHold(g, p, m) {
  if (m.on !== true) { cancelHold(g, p); return; }
  const kind = Object.hasOwn(KINDS, String(m.k)) ? KINDS[m.k] : null;
  if (!kind || !canHold(p, kind) || !kind.target(g, p, m.id)) return;
  if (p.hold && p.hold.k === m.k && p.hold.id === (m.id ?? null)) return; // key repeat
  p.hold = { k: m.k, id: kind.byId ? m.id : null, time: 0 };
  report(g, p, 0.01);
}
const canHold = (p, kind) => isAlive(p) && (kind.any || isHunter(p)) && (p.seat === null || (kind.seated && p.seat === 0));
const report = (g, p, pct) => g.emit({ t: 'hold', id: p.id, k: p.hold.k, pct, target: p.hold.id });

export function cancelHold(g, p) {
  if (!p.hold) return;
  report(g, p, 0);
  p.hold = null;
}

export function stepHolds(g) {
  for (const p of g.players.values()) {
    if (!p.hold) continue;
    const kind = KINDS[p.hold.k], target = canHold(p, kind) ? kind.target(g, p, p.hold.id) : null;
    if (!target) { cancelHold(g, p); continue; }
    p.hold.time += g.dt;
    if (p.hold.time >= kind.time) {
      cancelHold(g, p);
      kind.done(g, p, target);
    } else if (g.tick % 6 === 0) report(g, p, r2(p.hold.time / kind.time));
  }
}
/** A mate being revived does not bleed out in the meantime. */
export function isBeingRevived(g, t) {
  for (const p of g.players.values()) if (p.hold?.k === 'revive' && p.hold.id === t.id) return true;
  return false;
}
