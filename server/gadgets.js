// Things on the map that people use or break: barrels, crates, traps, trampolines and food. Data in GADGETS, places in shared/maps/gadgets.js.
// Every thing has a state: READY, BURNING (a barrel with its fuse lit) or USED (gone, empty, sprung). Clients get `gads {s}` with one digit per
// thing at the start of a round and when they join, and `gad {i, s}` when one changes. Ziplines and the jumps of people run on the clients.
import { GADGETS, MODES, TRUCK, WEAPONS, isExplosive } from '../shared/defs.js';
import { isTarget, rayGadget } from '../shared/maps/gadgets.js';
import { rv } from './protocol.js';
import { centre, dist, dist2d, eyeOf, inPlay, isAlive, isBurrowed, isHunter } from './actors.js';
import { LAG_SLACK, damage, explode, inCone, push } from './combat.js';
import { root } from './effects.js';
import { toLocal } from './truck.js';

export const READY = 0, BURNING = 1, USED = 2;
const TICKET = /^g(\d{1,3})$/;     // id of a thing in the hits of a shot
const AROUND = 12;                 // metres the truck may go before the things near it are looked for again
const AIM_SLACK = 1.2;             // metres a reported hit may pass beside the thing
const BOUNCE_AGAIN = 500, SNACK_BELOW = 0.6; // ms; share of the health below which a bot eats
const def = (x) => GADGETS[x.type];
const live = (g) => g.match.phase === 'live';

export function createGadgets(map) {
  const list = (map.gadgets ?? []).map((x) => ({ ...x, state: READY, at: Infinity, by: null, hp: GADGETS[x.type].hp ?? 0 }));
  const of = (...types) => list.filter((x) => types.includes(x.type));
  return { list, targets: list.filter((x) => isTarget(x.type)), traps: of('trap'), pads: of('trampoline'), food: of('stand', 'feeder'), ready: of('barrel') };
}
const statesOf = (g) => ({ t: 'gads', s: g.gadgets.list.map((x) => x.state).join('') });
/** For somebody who has just joined; null on a map without things. */
export const gadgetNews = (g) => (g.gadgets.list.length ? statesOf(g) : null);

/** Everything is back at the start of a round or in the break between two waves. */
export function resetGadgets(g) {
  if (!g.gadgets.list.length) return;
  for (const x of g.gadgets.list) Object.assign(x, { state: READY, at: Infinity, by: null, hp: def(x).hp ?? 0 });
  g.emit(statesOf(g));
}
export function shiftGadgets(g, away) { for (const x of g.gadgets.list) x.at += away; }

function set(g, x, state, more) {
  x.state = state;
  const again = def(x).again ?? (MODES[g.mode.id].solo ? def(x).soloAgain : null);
  if (state === USED) x.at = again ? g.now + again * 1000 : Infinity;
  g.emit({ t: 'gad', i: x.i, s: state, ...more });
}

/** Somebody hit it. by = actor or null; dmg counts for crates only. */
export function hitGadget(g, x, by, dmg = Infinity, delay = GADGETS.barrel.fuse) {
  if (x.state !== READY || !live(g)) return;
  if (x.type === 'barrel') {
    x.by = by;
    set(g, x, BURNING);
    x.at = g.now + delay * 1000;
  } else if (x.type === 'crate') {
    x.hp -= dmg;
    if (x.hp > 0) return;
    set(g, x, USED, { by: by?.id });
    if (by && !by.wild && isAlive(by)) loot(g, by);
  } else if (x.type === 'trap') set(g, x, USED);
}

/** What was in the crate. */
function loot(g, p) {
  const c = GADGETS.crate, dice = g.random();
  let k = 'money', n = Math.round((c.money[0] + g.random() * (c.money[1] - c.money[0])) / 10) * 10;
  if (isHunter(p)) {
    const guns = p.guns.filter((id) => !isExplosive(id) && p.ammo[id] < WEAPONS[id].mag + WEAPONS[id].reserve);
    if (dice < 0.45 && guns.length) {
      k = 'ammo'; n = 1;
      for (const id of guns) p.ammo[id] = Math.min(WEAPONS[id].mag + WEAPONS[id].reserve, p.ammo[id] + WEAPONS[id].mag);
      g.emit({ t: 'ammo', id: p.id, left: { ...p.ammo } });
    }
  } else if (dice < 0.35 && p.hp < p.maxHp) { k = 'heal'; n = heal(p, GADGETS.feeder.heal); } else if (dice < 0.65) {
    k = 'haste'; n = c.haste.time;
    if (p.bot) { p.slowUntil = g.now + n * 1000; p.slowK = c.haste.k; }
  }
  if (k === 'money') { p.money += n; g.dirtyR = true; }
  g.emit({ t: 'loot', id: p.id, k, n });
}
function heal(p, amount) {
  const before = p.hp;
  p.hp = Math.min(p.maxHp, p.hp + amount);
  return Math.round(p.hp - before);
}

/** `act {a:'use', id}`: a sausage for hunters, hay for animals. */
export function useGadget(g, p, i) {
  const x = Number.isInteger(i) ? g.gadgets.list[i] : null, d = x && def(x);
  if (!d?.heal || x.state !== READY || p.role !== d.who || p.seat !== null || p.hp >= p.maxHp || dist(p.pos, x.p) > d.reach + 1) return;
  const n = heal(p, d.heal);
  set(g, x, USED, { by: p.id });
  g.dirtyR = true;
  g.emit({ t: 'loot', id: p.id, k: 'heal', n });
}

// --- who hits what ---

/** Things a shooter's client says it hit: `hits` with id 'g<index>'. */
export function shootGadget(g, p, id, o, d, dmg) {
  const x = g.gadgets.list[Number(TICKET.exec(id)?.[1] ?? -1)];
  if (!x || !isTarget(x.type)) return;
  const h = def(x).h / 2, v = [x.p[0] - o[0], x.p[1] + h - o[1], x.p[2] - o[2]], along = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
  if (along < -1 || Math.hypot(v[0] - d[0] * along, v[1] - d[1] * along, v[2] - d[2] * along) > AIM_SLACK + along * 0.12) return;
  hitGadget(g, x, p, dmg);
}
/** Blows, bites and kicks. */
export function strikeGadgets(g, p, d, range, cone) {
  if (!live(g)) return;
  const eye = eyeOf(p);
  for (const x of g.gadgets.targets) {
    if (x.state !== READY || Math.abs(x.p[0] - eye[0]) > 6 || Math.abs(x.p[2] - eye[2]) > 6) continue;
    const { r, h } = def(x);
    if (inCone(eye, d, x.p, x.p[1], x.p[1] + h, range + r + LAG_SLACK * 0.5, cone) < Infinity && !g.world.blocked(eye, [x.p[0], x.p[1] + h * 0.6, x.p[2]])) hitGadget(g, x, p);
  }
}
/** A charge or a wheel goes over whatever stands within `reach` metres. */
export function trampleGadgets(g, by, pos, reach) {
  for (const x of g.gadgets.targets) if (x.state === READY && dist(x.p, pos) < reach + def(x).r) hitGadget(g, x, by);
}
/** An explosion lights other barrels a moment later. */
export function blastGadgets(g, p, radius, by) {
  const [a, b] = GADGETS.barrel.chain;
  for (const x of g.gadgets.targets) {
    const d = x.state === READY ? dist([x.p[0], x.p[1] + 0.5, x.p[2]], p) : Infinity;
    if (d < radius) hitGadget(g, x, by, 100, a + (b - a) * d / radius);
  }
}
/** Bolts, harpoons and nets: distance of the first thing along the flight or Infinity. */
export function gadgetAlong(g, o, d, len) {
  let best = null, at = Infinity;
  for (const x of g.gadgets.targets) {
    if (x.state !== READY || Math.abs(x.p[0] - o[0]) > 4 || Math.abs(x.p[2] - o[2]) > 4) continue;
    const t = rayGadget(o, d, x, len);
    if (t < at) { at = t; best = x; }
  }
  return best && { x: best, dist: at };
}
/** The truck drives over barrels, crates and traps. */
export function ramGadgets(g, driver) {
  const t = g.truck, reach = TRUCK.length / 2 + 1, all = g.gadgets;
  if (!all.around || Math.hypot(t.pos[0] - all.around.x, t.pos[2] - all.around.z) > AROUND) { // a short list for the next metres, big maps have hundreds
    const [x, , z] = t.pos;
    all.around = { x, z, list: all.targets.filter((q) => Math.hypot(q.p[0] - x, q.p[2] - z) < AROUND + reach * 1.5) };
  }
  for (const x of all.around.list) {
    if (x.state !== READY || Math.abs(x.p[0] - t.pos[0]) > reach || Math.abs(x.p[2] - t.pos[2]) > reach) continue;
    const l = toLocal(t, x.p), { r, h } = def(x);
    if (Math.abs(l[0]) < TRUCK.width / 2 + r && Math.abs(l[2]) < TRUCK.length / 2 + r && l[1] < 1.2 && l[1] > -h) hitGadget(g, x, driver);
  }
}
/** A barrel worth a shot at somebody standing at pos: close to him, not to the shooter. */
export function barrelBeside(g, pos, p) {
  for (const x of g.gadgets.ready) {
    if (x.state === READY && dist2d(x.p, pos) < 3.6 && Math.abs(x.p[1] - pos[1]) < 2.5 && dist2d(x.p, p.pos) > GADGETS.barrel.radius + 2 && !g.world.blocked(eyeOf(p), [x.p[0], x.p[1] + 0.6, x.p[2]])) return x;
  }
  return null;
}

// --- the passing of time ---

export function stepGadgets(g) {
  const { list, traps, pads, food } = g.gadgets;
  if (!list.length) return;
  for (const x of list) {
    if (g.now < x.at) continue;
    x.at = Infinity;
    if (x.state === BURNING) blow(g, x);
    else if (x.state === USED) { x.hp = def(x).hp ?? 0; set(g, x, READY); }
  }
  if (!live(g)) return;
  g.eachActor((a) => {
    if (!inPlay(a) || a.seat != null) return;
    for (const x of traps) {
      if (x.state !== READY || Math.abs(a.pos[0] - x.p[0]) > 1 || dist2d(a.pos, x.p) > GADGETS.trap.trigger || Math.abs(a.pos[1] - x.p[1]) > 0.45 || !isAlive(a) || isBurrowed(a)) continue;
      snap(g, x, a);
    }
    if (a.wild || a.bot) for (const x of pads) if (Math.abs(a.pos[0] - x.p[0]) < 1.2 && dist2d(a.pos, x.p) < GADGETS.trampoline.r * 0.85 && Math.abs(a.pos[1] - x.p[1]) < GADGETS.trampoline.h) bounce(g, a);
  });
  if (g.tick % 30 === 0) for (const p of g.players.values()) if (p.bot && isAlive(p) && p.hp < p.maxHp * SNACK_BELOW) for (const x of food) if (dist(p.pos, x.p) < def(x).reach) useGadget(g, p, x.i);
}
function blow(g, x) {
  const { radius, dmg } = GADGETS.barrel;
  set(g, x, USED);
  explode(g, null, [x.p[0], x.p[1] + 0.5, x.p[2]], { radius, dmg, by: x.by, w: 'barrel' });
}
function snap(g, x, a) {
  if (!root(g, a, GADGETS.trap.hold, 'trap')) return;
  set(g, x, USED, { id: a.id });
  damage(g, a, GADGETS.trap.dmg, { w: 'trap', p: rv(centre(a)) });
}
/** People jump on their own client. */
function bounce(g, a) {
  if (g.now - (a.bouncedAt ?? -1e9) < BOUNCE_AGAIN || a.vel[1] > 3) return;
  a.bouncedAt = g.now;
  push(g, a, [0, GADGETS.trampoline.up - Math.min(0, a.vel[1]), 0]);
}
