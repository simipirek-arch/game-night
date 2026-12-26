// The lifetime profile of a player. Pure: the browser keeps it (client/ui/profileStore.js), the server only checks the short card of it
// that goes to the others. Nothing here throws on bad data.
//
// A profile = {v, id, dev, parts, open, done, last}. Numbers only ever grow, and every computer writes to its own part (`dev`), so two
// copies are merged by taking the bigger number of each part: importing a code twice counts nothing twice.
// A match is first `open` under its key with the newest numbers of it, and is added to the part when it ends or when nothing was
// heard of it for STALE ms (somebody left, or closed the page); `done` remembers the keys, so that it never counts again.
import { ANIMALS, ANIMAL_WEAPONS, MODES, WEAPONS } from './defs.js';
import { HATS, KINDS, unlockedHats } from './hats.js';

export const VERSION = 1;
/** Numbers of `matchStats` that are added up, and those of which the best one counts. */
export const SUMS = ['kills', 'wildKills', 'knocked', 'downs', 'deaths', 'revives', 'sold', 'soldValue', 'stolen', 'eaten', 'headshots', 'quacks', 'horns', 'rolled', 'flips', 'runovers', 'barrels', 'selfBlasts', 'airS', 'burrowS', 'crates', 'snacks', 'spent'];
export const BESTS = ['longest', 'bestMulti', 'lifeS'];
const OWN = ['matches', 'awards', 'way', 'time']; // way = metres on foot and on the truck, time = seconds
const NUMBERS = [...SUMS, ...BESTS, ...OWN], IS_BEST = new Set(BESTS);
const TABLES = { wins: Object.keys(MODES), guns: [...Object.keys(WEAPONS), ...Object.keys(ANIMAL_WEAPONS), 'kick'], as: KINDS }; // wins per mode, damage per weapon, seconds per body
const MAX = 1e9, MAX_LAST = 20, MAX_DONE = 120, MAX_OPEN = 6, MAX_PARTS = 12;
export const STALE = 10 * 60_000;    // a dropped player can come back for a minute, a paused room lives for two
export const FULL_MATCH = 180;       // seconds after which a match counts as played even if it was left or stopped
const ID = /^[0-9a-f]{12}$/, KEY = /^[A-Za-z0-9-]{1,40}$/;

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const n0 = (v, max = MAX) => (typeof v === 'number' && v > 0 ? Math.min(max, Math.round(v)) : 0); // NaN is not > 0
const randomId = () => { const b = new Uint8Array(6); globalThis.crypto.getRandomValues(b); return [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); };

function cleanPart(v) {
  const p = {};
  if (!isObj(v)) return p;
  for (const k of NUMBERS) if (n0(v[k])) p[k] = n0(v[k]);
  for (const [name, keys] of Object.entries(TABLES)) {
    const t = {};
    if (isObj(v[name])) for (const k of keys) if (Object.hasOwn(v[name], k) && n0(v[name][k])) t[k] = n0(v[name][k]);
    if (Object.keys(t).length) p[name] = t;
  }
  return p;
}
/** into += part (max = false), or the bigger one of each number. */
function join(into, part, max = false) {
  for (const k of NUMBERS) if (part[k]) into[k] = max || IS_BEST.has(k) ? Math.max(into[k] ?? 0, part[k]) : Math.min(MAX, (into[k] ?? 0) + part[k]);
  for (const name in TABLES) if (part[name]) {
    const t = into[name] = { ...into[name] };
    for (const [k, v] of Object.entries(part[name])) t[k] = max ? Math.max(t[k] ?? 0, v) : Math.min(MAX, (t[k] ?? 0) + v);
  }
  return into;
}
const cleanRow = (r) => (isObj(r) ? {
  at: n0(r.at, 1e14), mode: Object.hasOwn(MODES, r.mode) ? r.mode : 'teams', map: typeof r.map === 'string' && /^\w{1,20}$/.test(r.map) ? r.map : '', end: r.end === true, won: r.won === true,
  kills: n0(r.kills), deaths: n0(r.deaths), money: n0(r.money), time: n0(r.time), awards: n0(r.awards),
} : null);

export const freshProfile = () => ({ v: VERSION, id: randomId(), dev: randomId(), parts: {}, open: {}, done: [], last: [] });

/** From the text in the storage; whatever is damaged is left out, and what is no profile at all becomes a fresh one. */
export function parseProfile(text) {
  let o = null;
  try { o = JSON.parse(text); } catch { /* damaged */ }
  if (!isObj(o) || o.v !== VERSION || !ID.test(o.id) || !ID.test(o.dev)) return freshProfile();
  const p = { v: VERSION, id: String(o.id), dev: String(o.dev), parts: {}, open: {}, done: [], last: [] };
  if (isObj(o.parts)) for (const [dev, part] of Object.entries(o.parts).slice(0, MAX_PARTS)) if (ID.test(dev)) p.parts[dev] = cleanPart(part);
  if (isObj(o.open)) for (const [key, e] of Object.entries(o.open).slice(0, MAX_OPEN)) if (KEY.test(key) && isObj(e) && cleanRow(e.row)) p.open[key] = { row: cleanRow(e.row), part: cleanPart(e.part) };
  if (Array.isArray(o.done)) p.done = o.done.filter((k) => typeof k === 'string' && KEY.test(k)).slice(-MAX_DONE);
  if (Array.isArray(o.last)) p.last = o.last.map(cleanRow).filter(Boolean).slice(0, MAX_LAST);
  return p;
}

function close(p, key) {
  const { row, part } = p.open[key];
  delete p.open[key];
  p.done.push(key);
  if (p.done.length > MAX_DONE) p.done.splice(0, p.done.length - MAX_DONE);
  join(p.parts[p.dev] ??= {}, part);
  p.last = [row, ...p.last].sort((a, b) => b.at - a.at).slice(0, MAX_LAST);
}
/** Adds the matches nothing was heard of for a while. Returns whether there were any. */
export function closeStale(p, now) {
  const old = Object.keys(p.open).filter((k) => now - p.open[k].row.at > STALE || p.open[k].row.at > now + STALE);
  for (const k of old) close(p, k);
  return old.length > 0;
}
/**
 * The message `mine` of the server: what this player did in one match so far, end = it is over. May come any number of times; returns
 * whether the profile changed.
 */
export function record(p, m, now) {
  if (!isObj(m) || typeof m.k !== 'string' || !KEY.test(m.k) || p.done.includes(m.k)) return false;
  closeStale(p, now);
  const s = isObj(m.s) ? m.s : {}, end = m.end === true, time = n0(m.time), won = end && m.won === true, mode = Object.hasOwn(MODES, m.mode) ? m.mode : 'teams';
  const part = cleanPart({ ...s, guns: m.guns, as: m.as, time, awards: end ? m.awards : 0, way: n0(s.walkM) + n0(s.driveM) + n0(s.rideM), matches: end || time >= FULL_MATCH ? 1 : 0, wins: won ? { [mode]: 1 } : {} });
  p.open[m.k] = { row: cleanRow({ at: now, mode, map: m.map, end, won, kills: part.kills, deaths: part.deaths, money: part.soldValue, time, awards: part.awards }), part };
  if (end) close(p, m.k);
  const keys = Object.keys(p.open);
  if (keys.length > MAX_OPEN) close(p, keys.sort((a, b) => p.open[a].row.at - p.open[b].row.at)[0]);
  return true;
}

/** Everything added up, with 0 for what never happened, and `won`, `hunterS`, `animalS`, `gun`, `animal` worked out. */
export function totals(p) {
  const t = {};
  for (const part of Object.values(p.parts)) join(t, part);
  for (const e of Object.values(p.open)) join(t, e.part);
  for (const k of NUMBERS) t[k] ??= 0;
  for (const name in TABLES) t[name] ??= {};
  const best = (o, ids) => ids.reduce((b, id) => ((o[id] ?? 0) > (o[b] ?? 0) ? id : b), null);
  t.won = Object.values(t.wins).reduce((a, b) => a + b, 0);
  t.hunterS = t.as.hunter ?? 0;
  t.animalS = Object.keys(ANIMALS).reduce((n, id) => n + (t.as[id] ?? 0), 0);
  t.gun = best(t.guns, TABLES.guns);
  t.animal = best(t.as, Object.keys(ANIMALS));
  return t;
}
export const lastMatches = (p) => [...Object.values(p.open).map((e) => e.row), ...p.last].sort((a, b) => b.at - a.at).slice(0, MAX_LAST);

/** Puts another copy into this one: other computers' parts, the bigger number of each. */
export function mergeProfile(p, other) {
  for (const [dev, part] of Object.entries(other.parts)) {
    if (!p.parts[dev] && Object.keys(p.parts).length >= MAX_PARTS) continue;
    join(p.parts[dev] ??= {}, part, true);
  }
  p.done = [...new Set([...other.done, ...p.done])].slice(-MAX_DONE);
  p.id = other.id; // the friends know him under this one
  return p;
}

// --- text code for another computer ---
const PREFIX = 'BOYZ1';
const checksum = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return (h >>> 0).toString(36); };
/** A few hundred characters: totals only, without the list of the last matches. */
export function exportCode(p) {
  const c = structuredClone(p);
  for (const k of Object.keys(c.open)) join(c.parts[c.dev] ??= {}, c.open[k].part);
  const parts = Object.entries(c.parts).map(([dev, part]) => [dev, NUMBERS.map((k) => part[k] ?? 0).join(',').replace(/(,0)+$/, ''), ...Object.entries(TABLES).map(([name]) => part[name] ?? 0)]);
  const body = btoa(JSON.stringify([c.id, parts])).replace(/=+$/, '');
  return `${PREFIX}.${body}.${checksum(body)}`;
}
/** A profile, or null when the code is damaged or no code. */
export function importCode(text) {
  try {
    const [prefix, body, sum] = String(text).replace(/\s+/g, '').split('.');
    if (prefix !== PREFIX || checksum(body) !== sum) return null;
    const [id, list] = JSON.parse(atob(body)), parts = {};
    for (const [dev, numbers, ...tables] of list) {
      const part = {};
      String(numbers).split(',').forEach((v, i) => { part[NUMBERS[i]] = Number(v); });
      Object.keys(TABLES).forEach((name, i) => { part[name] = tables[i]; });
      parts[dev] = part;
    }
    const p = parseProfile(JSON.stringify({ v: VERSION, id, dev: randomId(), parts }));
    return p.id === id ? p : null;
  } catch { return null; }
}

// --- what the others see ---
/** Fields of the card, all whole numbers, and the most each can be. */
export const CARD = { matches: 1e5, won: 1e5, kills: 1e6, wildKills: 1e6, deaths: 1e6, revives: 1e6, soldValue: MAX, stolen: 1e6, eaten: 1e6, quacks: 1e6, longest: 2000, way: MAX, time: MAX, awards: 1e6, hats: HATS.length };
export function makeCard(p) {
  const t = totals(p), c = { id: p.id };
  t.hats = unlockedHats(t).length;
  for (const k in CARD) if (n0(t[k], CARD[k])) c[k] = n0(t[k], CARD[k]);
  return c;
}
/** From the network or the storage; null = no card. Only the known numbers are left. */
export function cleanCard(v) {
  if (!isObj(v) || typeof v.id !== 'string' || !ID.test(v.id)) return null;
  const c = { id: v.id };
  for (const k in CARD) if (n0(v[k], CARD[k])) c[k] = n0(v[k], CARD[k]);
  return c;
}
