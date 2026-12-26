// Random events: which round gets what, lightning, night, airdrops, the golden duck and presents. Data in EVENTS and AIRDROP.
// The plan of a match is drawn once, and both halves of a team match use the same one, so that each team meets the same events on each side.
// `g.happen` is what goes on in this round. Clients get crates and presents in `R` (whoever joins late or comes back has them at once), lightning as `bolt`
// and `strike`. A mode calls startEvent when a round begins; the rest follows from the phase: things appear in `live` and are gone as soon as it is over.
import { AIRDROP, ANIMAL_WEAPONS, EVENTS, EVENT_LEVELS, WEAPONS } from '../shared/defs.js';
import { r2, rv } from './protocol.js';
import { centre, dist, dist2d, isAlive, isHunter } from './actors.js';
import { addWild, setMood } from './ai.js';
import { damage, push } from './combat.js';
import { giveArm, giveGun } from './economy.js';
import { blastGadgets } from './gadgets.js';
import { navOf } from './nav.js';
import { closestOnTruck, damageTruck } from './truck.js';
import { wildSpot } from './zones.js';

const TAU = Math.PI * 2;
const FIRST_BOLT = 6;         // seconds of a round without lightning
const HEAD_ROOM = 6;          // metres above the ground in which a bolt still hits somebody who flies
const TELL_GOLD = 1000;       // ms between two reports of the golden duck
const GOLD_AWAY = 45;         // seconds of a round after which the golden duck also visits the district next door

const between = (g, [a, b]) => a + g.random() * (b - a);
const fits = (id, mode) => !EVENTS[id].modes || EVENTS[id].modes.includes(mode);

/** n rounds: [{event: id|null, drop: 0..1|null}], drop = when a crate comes, as a share of AIRDROP.at. forced[i] = an event that is there anyway. */
export function planEvents(g, n, forced = []) {
  const level = EVENT_LEVELS[g.settings.events] ?? EVENT_LEVELS.some, plan = [];
  let last = null;
  for (let i = 0; i < n; i++) {
    let event = forced[i] ?? null;
    const lucky = g.random() < level.chance, dice = g.random(), drop = g.random() < AIRDROP.chance, when = g.random();
    if (!event && lucky && (i > 0 || level.first || n === 1)) {
      const list = Object.keys(EVENTS).filter((id) => id !== last && id !== forced[i + 1] && fits(id, g.mode.id)), sum = list.reduce((s, id) => s + EVENTS[id].weight, 0);
      let left = dice * sum;
      event = list.find((id) => (left -= EVENTS[id].weight) < 0) ?? list.at(-1);
    }
    plan.push({ event, drop: level.chance && drop && !EVENTS[event]?.drops ? when : null });
    last = event;
  }
  return plan;
}
export const eventOf = (id) => (id ? { id, name: EVENTS[id].name, desc: EVENTS[id].desc } : null);

/** Round number i (from 0) begins. seconds = how long its hunt lasts. */
export function startEvent(g, i, seconds) {
  clearEvents(g);
  const { event = null, drop = null } = g.plan?.[i] ?? {}, times = EVENTS[event]?.drops?.map((k) => k * seconds) ?? (drop === null ? [] : [AIRDROP.at[0] + drop * (AIRDROP.at[1] - AIRDROP.at[0])]);
  g.match.event = eventOf(event);
  // In a short round the crate comes earlier; there must be time to fight for it.
  g.happen = { id: event, on: false, dropAt: times.map((t) => Math.min(t, seconds - AIRDROP.fall - AIRDROP.left)).filter((t) => t > 0), drops: [], bolts: [], boltAt: Infinity, gifts: null, opened: '', goldAt: Infinity, goldTold: null, next: 1 };
  g.dirtyR = true;
}
/** Nothing of an event is left on the map. */
export function clearEvents(g) {
  const h = g.happen;
  if (!h) return;
  if (h.drops.length || h.gifts) g.dirtyR = true;
  if (h.goldTold) g.emit({ t: 'gold', p: null });
  Object.assign(h, { on: false, over: true, dropAt: [], drops: [], bolts: [], boltAt: Infinity, gifts: null, opened: '', goldAt: Infinity, goldTold: null });
}
export function shiftEvents(g, away) {
  const h = g.happen;
  if (!h) return;
  h.boltAt += away; h.goldAt += away; h.startedAt += away;
  if (h.on) h.dropAt = h.dropAt.map((t) => t + away);
  for (const d of h.drops) { d.at += away; d.land += away; if (d.gone) d.gone += away; }
  for (const b of h.bolts) b.at += away;
}
/** Fields of `R`. */
export function eventState(g) {
  const h = g.happen;
  return {
    drops: h?.drops.length ? h.drops.map((d) => ({ id: d.id, p: d.p, yaw: d.yaw, at: Math.round(d.at), land: Math.round(d.land), by: d.by ?? undefined })) : null,
    gifts: h?.gifts, giftsOpen: h?.gifts ? h.opened : null,
  };
}
/** What somebody who joins now has to know on top of `R`. */
export const eventNews = (g) => (g.happen?.bolts ?? []).map((b) => bolt(g, b));

// --- places ---

/** Solid ground under the open sky. */
function openAt(g, x, z, r = 1.5) {
  const lim = g.map.half - 6;
  if (Math.abs(x) > lim || Math.abs(z) > lim) return null;
  const y = g.map.heightAt(x, z);
  if (g.map.waterLevel !== null && y < g.map.waterLevel) return null;
  for (const [a, b] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
    const h = g.map.heightAt(x + a, z + b);
    if (Math.abs(h - y) > 1 || Math.abs(g.world.groundAt(x + a, z + b) - h) > 0.35) return null;
  }
  return [r2(x), r2(g.world.groundAt(x, z)), r2(z)];
}
/** A random place in the hunting ground that can be walked to, or null. */
function freeSpot(g, share = 0.8) {
  const c = g.zone ?? { x: 0, z: 0, r: g.map.half * 0.75 }, a = g.random() * TAU, r = Math.sqrt(g.random()) * c.r * share, at = navOf(g.world).standable(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r);
  return at && openAt(g, at[0], at[1]);
}
/** For the crate: about as far from the nearest hunter as from the nearest animal, and at nobody's feet. */
function dropSpot(g) {
  const near = (p, hunter) => { let d = Infinity; for (const q of g.players.values()) if (isAlive(q) && isHunter(q) === hunter) d = Math.min(d, dist2d(q.pos, p)); return d; };
  let best = null, score = Infinity;
  for (let i = 0; i < 30; i++) {
    const p = freeSpot(g);
    if (!p) continue;
    const a = near(p, true), b = near(p, false), d = Math.min(a, b);
    const v = (a < Infinity && b < Infinity ? Math.abs(a - b) : 0) + (d < 25 ? (25 - d) * 4 : 0) + (d < Infinity ? Math.max(0, d - 80) : 0) + g.random() * 8;
    if (v < score) { score = v; best = p; }
  }
  return best;
}
const underRoof = (g, pos, height = 1.3) => g.world.groundAt(pos[0], pos[2]) > pos[1] + height;

// --- every tick ---

export function stepEvents(g) {
  const h = g.happen;
  if (!h) return;
  if (g.match.phase !== 'live') { if (h.on) clearEvents(g); return; }
  if (!h.on) { if (!h.over) begin(g, h); return; }
  if (h.dropAt.length && g.now >= h.dropAt[0]) { h.dropAt.shift(); drop(g, h); }
  for (const d of h.drops) if (d.gone && g.now >= d.gone) { h.drops = h.drops.filter((x) => x !== d); g.dirtyR = true; break; }
  if (h.id === 'storm') storm(g, h);
  else if (h.gifts && g.tick % 3 === 0) openGifts(g, h);
  if (g.now >= h.goldAt) reportGold(g, h);
}
function begin(g, h) {
  h.on = true;
  h.startedAt = g.now;
  h.dropAt = h.dropAt.map((t) => g.now + t * 1000);
  if (h.id === 'storm') h.boltAt = g.now + FIRST_BOLT * 1000;
  if (h.id === 'gifts') wrapGifts(g, h);
  if (h.id === 'goldduck') {
    let gold = [...g.wildlife.values()].find((w) => w.gold);
    if (!gold && g.mode.rules.wildlife) { const s = wildSpot(g); gold = addWild(g, 'duck', [s.x, 0, s.z], { gold: true }); }
    if (gold) { gold.brain = goldBrain; gold.thinkAt = 0; h.goldAt = g.now + EVENTS.goldduck.showAfter * 1000; }
  }
}

// --- storm ---

const bolt = (g, b) => ({ t: 'bolt', id: b.id, p: b.p, time: r2(Math.max(0, b.at - g.now) / 1000) });
function storm(g, h) {
  const E = EVENTS.storm;
  if (g.now >= h.boltAt) {
    h.boltAt = g.now + between(g, E.every) * 1000;
    const p = boltSpot(g);
    if (p) { const b = { id: h.next++, p, at: g.now + E.warn * 1000 }; h.bolts.push(b); g.emit(bolt(g, b)); }
  }
  while (h.bolts.length && g.now >= h.bolts[0].at) strike(g, h.bolts.shift());
}
/** Near somebody, but nobody stands in it when it begins to glow. */
function boltSpot(g) {
  const E = EVENTS.storm, all = [...g.players.values()].filter((p) => isAlive(p) && !p.travel);
  if (!all.length) return null;
  const q = all[Math.floor(g.random() * all.length)];
  for (let i = 0; i < 14; i++) {
    const a = g.random() * TAU, r = between(g, E.near), p = openAt(g, q.pos[0] + Math.cos(a) * r, q.pos[2] + Math.sin(a) * r, 0.6);
    if (p && all.every((o) => dist2d(o.pos, p) > E.radius + 1)) return p;
  }
  return null;
}
function strike(g, { id, p }) {
  const { dmg, radius } = EVENTS.storm;
  g.emit({ t: 'strike', id, p });
  const hit = [];
  g.eachActor((a) => { if (isAlive(a) && dist2d(a.pos, p) <= radius && a.pos[1] - p[1] < HEAD_ROOM && p[1] - a.pos[1] < 3 && !underRoof(g, a.pos)) hit.push(a); });
  for (const a of hit) damage(g, a, dmg, { w: 'bolt', p: centre(a) });
  blastGadgets(g, p, radius, null);
  if (!g.truck.flipped && dist2d(closestOnTruck(g.truck, p), p) <= radius) damageTruck(g, dmg, null, [0, 0, 0]);
}
/** The marked place somebody at pos stands in or next to; bots walk out of it. */
export function boltAt(g, pos) {
  const l = g.happen?.bolts;
  if (l?.length) for (const b of l) if (dist2d(b.p, pos) < EVENTS.storm.radius + 1.2) return b;
  return null;
}

// --- crates ---

function drop(g, h) {
  const p = dropSpot(g);
  if (!p) return;
  h.drops.push({ id: h.next++, p, yaw: r2(g.random() * TAU), at: g.now, land: g.now + AIRDROP.fall * 1000, by: null, gone: 0 });
  g.dirtyR = true;
  g.emit({ t: 'msg', m: 'Letadlo shazuje bednu se zbraněmi! Kdo první podrží F, ten ji má.' });
}
/** The crate on the ground or on its way that nobody has opened. */
export const dropOf = (g, id = null) => g.happen?.drops.find((d) => d.by === null && (id === null || d.id === id)) ?? null;
export const dropToOpen = (g, p, id) => { const d = dropOf(g, id); return d && g.now >= d.land && dist(d.p, p.pos) <= AIRDROP.reach ? d : null; };
export function openDrop(g, p, d) {
  d.by = p.id;
  d.gone = g.now + 4000;
  g.dirtyR = true;
  let k = null;
  if (isHunter(p)) {
    const guns = AIRDROP.guns.filter((id) => !p.guns.includes(id));
    k = guns[Math.floor(g.random() * guns.length)] ?? null;
    if (k) giveGun(g, p, k);
  } else if (g.random() < 0.6) {
    const arms = (p.species === 'duck' ? AIRDROP.beakArms : AIRDROP.arms).filter((id) => !p.arms.includes(id));
    k = arms[Math.floor(g.random() * arms.length)] ?? null;
    if (k) giveArm(g, p, k);
  }
  if (!k) { p.money += AIRDROP.money; p.hp = Math.max(p.hp, p.maxHp); }
  g.emit({ t: 'crate', id: p.id, drop: d.id, k: k ?? 'money', name: k ? (WEAPONS[k] ?? ANIMAL_WEAPONS[k]).name : `${AIRDROP.money} $ a plné zdraví` });
}

// --- presents ---

function wrapGifts(g, h) {
  const list = [];
  for (let i = 0; i < 60 && list.length < EVENTS.gifts.count; i++) { const p = freeSpot(g, 0.75); if (p && list.every((q) => dist2d(q, p) > 8)) list.push(p); }
  if (!list.length) return;
  h.gifts = list;
  h.opened = '0'.repeat(list.length);
  g.dirtyR = true;
}
function openGifts(g, h) {
  const E = EVENTS.gifts;
  for (const p of g.players.values()) {
    if (!isAlive(p) || p.seat !== null || p.travel) continue;
    const i = h.gifts.findIndex((q, n) => h.opened[n] === '0' && dist(q, p.pos) < E.reach);
    if (i < 0) continue;
    h.opened = h.opened.slice(0, i) + '1' + h.opened.slice(i + 1);
    let k = 'money', n = E.money;
    if (g.random() < E.bang) {
      k = 'bang'; n = 0;
      const a = g.random() * TAU;
      push(g, p, [Math.cos(a) * 4, E.up, Math.sin(a) * 4]);
      damage(g, p, Math.min(E.dmg, p.hp - 1), { w: 'gift', p: centre(p) }); // it frightens, it does not kill
    } else if (p.hp < p.maxHp && g.random() < 0.5) { k = 'heal'; n = Math.round(Math.min(E.heal, p.maxHp - p.hp)); p.hp += n; } else p.money += n;
    g.emit({ t: 'gift', id: p.id, i, k, n, p: h.gifts[i] });
    g.dirtyR = true;
  }
}

// --- golden duck ---

/** Flies in long lines from place to place, sits down now and then, and after a while visits the district next door. */
function goldBrain(g, w) {
  const E = EVENTS.goldduck;
  w.thinkAt = g.now + 250;
  if (w.mood === 'land') { w.speed = 1.5; if (w.grounded) { setMood(w, 'idle'); w.speed = 0; w.readyAt = g.now + E.rest * 1000; } return; }
  if (w.mood === 'idle' && g.now < w.readyAt && g.now - w.hurtAt > 1500) { w.speed = 0; return; }
  if (w.mood !== 'fly') { w.legs = 2 + Math.floor(g.random() * 2); w.goal = null; w.grounded = false; }
  w.mood = 'fly';
  w.speed = E.speed;
  if (!w.goal || dist2d(w.goal, w.pos) < 9) {
    if (w.goal && --w.legs <= 0 && !underRoof(g, w.pos)) { setMood(w, 'land'); return; }
    w.goal = goldGoal(g, w);
  }
  w.heading = Math.atan2(w.pos[0] - w.goal[0], w.pos[2] - w.goal[2]);
}
function goldGoal(g, w) {
  const z = g.zone ?? { x: 0, z: 0, r: g.map.half * 0.7, i: -1 }, list = g.world.map.districts, away = list && w.legs === 1 && g.now - g.happen.startedAt > GOLD_AWAY * 1000;
  const to = away ? list.filter((_, i) => i !== z.i).sort((a, b) => Math.hypot(a.x - z.x, a.z - z.z) - Math.hypot(b.x - z.x, b.z - z.z))[0] : z;
  for (let i = 0; ; i++) {
    const a = g.random() * TAU, r = Math.sqrt(g.random()) * to.r * 0.7, lim = g.map.half - 14, p = [Math.max(-lim, Math.min(lim, to.x + Math.cos(a) * r)), 0, Math.max(-lim, Math.min(lim, to.z + Math.sin(a) * r))];
    if (i > 6 || dist2d(p, w.pos) > 30) return p;
  }
}
/** Where the golden duck is, alive or not; null when somebody has sold or eaten it. */
export function goldAt(g) {
  for (const w of g.wildlife.values()) if (w.gold) return w.pos;
  for (const c of g.carcasses.values()) if (c.gold) return c.where === 'carried' ? g.actor(c.by)?.pos ?? c.pos : c.where === 'bed' ? g.truck.pos : c.pos;
  return null;
}
/** The one the bots may know about: everybody has seen it on the compass. */
export const knownGold = (g) => (g.happen?.goldTold ? goldAt(g) : null);
function reportGold(g, h) {
  const p = goldAt(g);
  h.goldAt = p ? g.now + TELL_GOLD : Infinity;
  if (p && !h.goldTold) g.emit({ t: 'msg', m: 'Zlatá kachna je na dohled! Kompas ukazuje, kde je.' });
  h.goldTold = p ? true : null;
  g.emit({ t: 'gold', p: p && rv(p) });
}
