// Wire format of what the server sends often. Pure code, used by the server, the client and the test bots.
//
// Snapshots `S` are binary (little-endian). Everybody gets the same bytes: a delta against the previous broadcast,
// or a keyframe (once a second, and for a client that is new or missed something).
//   u8 version, u8 bits, u32 ts, [truck], u8 n + n actors, u8 n + n removed ids, u8 n + n carcasses, u8 n + n shots
//   actor:   id, u8 mask, then the fields in the mask: x z (i16 cm), y (i16 cm), yaw (i16), pitch (i8), flags (u16), w (u8), hp (u16)
//   truck:   x y z (i16 cm), yaw pitch roll (i16), steer (i8), speed (i16 cm/s)
//   carcass: id, x y z (i16 cm), ry (i16)
//   shot:    id, w (u8, index in WEAPON_IDS followed by ANIMAL_WEAPON_IDS and 'mounted'), o (3 x i16 cm), u8 n + n directions (yaw, pitch as i16)
//   ids are one byte below 128, else two.
// On big maps a client gets wildlife only from its surroundings (`near`): then its bytes are written for it alone, in the same format.
// Round state `R` is JSON: whole, or `r` with only the fields that changed.

import { ANIMAL_WEAPON_IDS, MOUNTED, NET_HZ, WEAPON_IDS } from './defs.js';

const VERSION = 2;
const SHOT_IDS = [...WEAPON_IDS, ...ANIMAL_WEAPON_IDS, MOUNTED.id];
const KEY = 1, TRUCK = 2, WILD = 4;                                  // bits of the header
const XZ = 1, Y = 2, YAW = 4, PITCH = 8, FLAGS = 16, W = 32, HP = 64; // bits of the actor mask
const ALL = 127;
const KEY_EVERY = NET_HZ;                  // snapshots: once a second
export const WILD_EVERY = Math.round(NET_HZ / 10); // wildlife moves in every third snapshot (10 Hz)
const WILD_ID = 100;   // ids of wildlife start here
const TURN = 32768 / Math.PI;

const i16 = (v) => Math.max(-32768, Math.min(32767, Math.round(v))) || 0;
const cm = (v) => i16(v * 100);
/** Angle to a signed 16-bit turn; full turns wrap around. */
const turn = (v) => (Math.round(v * TURN) << 16 >> 16);
const i8 = (v, k) => Math.max(-127, Math.min(127, Math.round(v * k))) || 0;
const PITCH_K = 127 / 1.6, STEER_K = 100;

// --- writing ---

const out = new Uint8Array(64 * 1024), view = new DataView(out.buffer); // encoding is synchronous, one buffer is enough
let at = 0;
const u8 = (v) => { out[at++] = v; };
const w16 = (v) => { view.setInt16(at, v, true); at += 2; };
const id = (v) => { if (v < 128) u8(v); else { u8(v & 127 | 128); u8(v >> 7); } };

/** Quantised actor: [id, x, z, y, yaw, pitch, flags, w, hp] */
const packActor = (r) => [r[0], cm(r[1]), cm(r[3]), cm(r[2]), turn(r[4]), i8(r[5], PITCH_K), r[6] & 0xffff, r[7] & 0xff, Math.min(65535, r[8])];
function changes(a, b) {
  if (!a) return ALL;
  return (a[1] !== b[1] || a[2] !== b[2] ? XZ : 0) | (a[3] !== b[3] ? Y : 0) | (a[4] !== b[4] ? YAW : 0) | (a[5] !== b[5] ? PITCH : 0)
    | (a[6] !== b[6] ? FLAGS : 0) | (a[7] !== b[7] ? W : 0) | (a[8] !== b[8] ? HP : 0);
}
function writeActor(a, mask) {
  id(a[0]); u8(mask);
  if (mask & XZ) { w16(a[1]); w16(a[2]); }
  if (mask & Y) w16(a[3]);
  if (mask & YAW) w16(a[4]);
  if (mask & PITCH) u8(a[5]);
  if (mask & FLAGS) w16(a[6]);
  if (mask & W) u8(a[7]);
  if (mask & HP) w16(a[8]);
}
const packTruck = (t) => [cm(t[0]), cm(t[1]), cm(t[2]), turn(t[3]), turn(t[4]), turn(t[5]), i8(t[6], STEER_K), cm(t[7])];
const equal = (a, b) => a !== null && a.every((v, i) => v === b[i]);

/**
 * One per match. encode({ts, a, tr, c, shots}) -> {data, key()}: the bytes for clients that follow the stream, and a keyframe
 * for the others. Rows of `a` are [id, x, y, z, yaw, pitch, flags, w, hp]; all actors are given each time.
 */
export function createSnapshotEncoder() {
  const sent = new Map(); // id -> quantised actor as the clients know it
  let truck = null, count = 0;
  const hiddenIds = new WeakMap(); // client -> Set of ids of wildlife it does not know about

  function write(key, wild, s, list, gone, hide = null) {
    at = 0;
    u8(VERSION); u8((key ? KEY : 0) | (key || list.truck ? TRUCK : 0) | (wild ? WILD : 0));
    view.setUint32(at, s.ts, true); at += 4;
    if (key || list.truck) { for (let i = 0; i < 6; i++) w16(truck[i]); u8(truck[6]); w16(truck[7]); }
    if (key) { u8(sent.size - (hide?.size ?? 0)); for (const a of sent.values()) if (!hide?.has(a[0])) writeActor(a, ALL); } else {
      u8(list.length);
      for (const [a, mask] of list) writeActor(a, mask);
    }
    u8(key ? 0 : gone.length);
    if (!key) for (const g of gone) id(g);
    const c = s.c.slice(0, 255), shots = s.shots.slice(0, 255);
    u8(c.length);
    for (const r of c) { id(r[0]); w16(cm(r[1])); w16(cm(r[2])); w16(cm(r[3])); w16(turn(r[4])); }
    u8(shots.length);
    for (const e of shots) {
      id(e.id); u8(SHOT_IDS.indexOf(e.w));
      for (const v of e.o) w16(cm(v));
      u8(e.d.length);
      for (const d of e.d) { w16(turn(Math.atan2(-d[0], -d[2]))); w16(turn(Math.asin(Math.max(-1, Math.min(1, d[1]))))); }
    }
    return out.slice(0, at);
  }

  return {
    encode(s) {
      const wild = count % WILD_EVERY === 0, key = count % KEY_EVERY === 0;
      count++;
      const list = [], gone = [], here = new Set();
      for (const row of s.a) {
        here.add(row[0]);
        if (row[0] >= WILD_ID && !wild) continue;
        const a = packActor(row), mask = changes(sent.get(row[0]), a);
        if (mask) { sent.set(row[0], a); list.push([a, mask]); }
      }
      for (const k of sent.keys()) if (!here.has(k)) { sent.delete(k); gone.push(k); }
      const tr = packTruck(s.tr);
      list.truck = !equal(truck, tr);
      truck = tr;
      let full = null;
      const whole = () => (full ??= write(true, true, s, list, gone)), data = key ? whole() : write(false, wild, s, list, gone);
      /**
       * The bytes for one client. who = any object that stands for it, needsKey = it has missed something, near(actor, known) = should it know about this
       * wild animal? actor = [id, x, z] in cm, known = it does now. Without `near` everybody gets the same.
       */
      const forClient = (who, needsKey, near) => {
        const before = hiddenIds.get(who);
        if (!near && !before) return needsKey ? whole() : data;
        const hide = wild || needsKey || key || !near ? new Set() : before;
        if (hide !== before && near) for (const [k, a] of sent) if (k >= WILD_ID && !near(a, !before?.has(k))) hide.add(k);
        if (hide?.size) hiddenIds.set(who, hide); else hiddenIds.delete(who);
        if (!hide?.size && !before?.size) return needsKey ? whole() : data;
        if (needsKey || key) return write(true, true, s, list, gone, hide);
        const rows = list.filter(([a]) => !hide.has(a[0]) && !before?.has(a[0])), left = gone.filter((k) => !before?.has(k));
        rows.truck = list.truck;
        if (before) for (const k of before) if (!hide.has(k) && sent.has(k)) rows.push([sent.get(k), ALL]);
        for (const k of hide) if (!before?.has(k)) left.push(k);
        return write(false, wild, s, rows, left);
      };
      return { data, key: whole, forClient };
    },
  };
}

// --- reading ---

/**
 * One per connection. decode(data) takes a WebSocket message (string or bytes) and returns the message object, or null when there
 * is nothing to use. Snapshots come out as {t:'S', ts, a, wild, gone, tr, c, shots}: `a` has every actor again, also those that
 * did not change, except wildlife when `wild` is false. `r` comes out as a whole `R`.
 */
export function createDecoder() {
  const actors = new Map();
  let truck = null, synced = false, round = null;

  function snapshot(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    let p = 0;
    const r8 = () => b[p++], s8 = () => v.getInt8(p++), r16 = () => { p += 2; return v.getInt16(p - 2, true); };
    const m = () => r16() / 100, ang = () => r16() / TURN;
    const rid = () => { const x = b[p++]; return x < 128 ? x : x & 127 | b[p++] << 7; };
    if (r8() !== VERSION) return null;
    const bits = r8(), key = (bits & KEY) !== 0;
    if (!key && !synced) return null; // cannot be understood without the keyframe before it
    synced = true;
    const ts = v.getUint32(p, true); p += 4;
    if (bits & TRUCK) truck = [m(), m(), m(), ang(), ang(), ang(), s8() / STEER_K, m()];
    const known = key ? new Set() : null, gone = [];
    for (let n = r8(); n > 0; n--) {
      const k = rid(), mask = r8(), old = actors.get(k), a = old ? old.slice() : [k, 0, 0, 0, 0, 0, 0, 0, 0];
      if (mask & XZ) { a[1] = m(); a[3] = m(); }
      if (mask & Y) a[2] = m();
      if (mask & YAW) a[4] = ang();
      if (mask & PITCH) a[5] = s8() / PITCH_K;
      if (mask & FLAGS) a[6] = r16() & 0xffff;
      if (mask & W) a[7] = r8();
      if (mask & HP) a[8] = r16() & 0xffff;
      actors.set(k, a);
      known?.add(k);
    }
    for (let n = r8(); n > 0; n--) { const k = rid(); actors.delete(k); gone.push(k); }
    if (key) for (const k of actors.keys()) if (!known.has(k)) { actors.delete(k); gone.push(k); }
    const c = [], shots = [];
    for (let n = r8(); n > 0; n--) c.push([rid(), m(), m(), m(), ang()]);
    for (let n = r8(); n > 0; n--) {
      const e = { t: 'shot', id: rid(), w: SHOT_IDS[r8()], o: [m(), m(), m()], d: [] };
      for (let k = r8(); k > 0; k--) { const yaw = ang(), y = ang(), h = Math.cos(y); e.d.push([-Math.sin(yaw) * h, Math.sin(y), -Math.cos(yaw) * h]); }
      shots.push(e);
    }
    const wild = (bits & WILD) !== 0, a = [];
    for (const row of actors.values()) if (wild || row[0] < WILD_ID) a.push(row);
    return { t: 'S', ts, a, wild, gone, tr: truck, c, shots };
  }

  return {
    decode(data) {
      if (typeof data !== 'string') return snapshot(data instanceof Uint8Array ? data : new Uint8Array(data));
      const m = JSON.parse(data);
      if (m.t === 'R') round = m;
      else if (m.t === 'r') return round && (round = mergeRound(round, m));
      return m;
    },
    /** New connection: wait for a keyframe. What was known stays, so that actors who left meanwhile are reported as gone. */
    reset() { synced = false; round = null; },
  };
}

// --- round state ---

/** Fields of b that differ from a, or null. Both are plain JSON data; a field that disappeared becomes null. */
function diff(a, b) {
  let d = null;
  for (const k in b) if (a[k] !== b[k] && (typeof b[k] !== 'object' || JSON.stringify(a[k]) !== JSON.stringify(b[k]))) (d ??= {})[k] = b[k];
  for (const k in a) if (!(k in b)) (d ??= {})[k] = null;
  return d;
}

/** Message with the changes from one `R` to the next, null when nothing changed, or the new one itself when most of it did. */
export function diffRound(before, next) {
  if (!before || before.phase !== next.phase || before.round !== next.round || before.half !== next.half
    || before.players.length !== next.players.length || before.players.some((p, i) => p.id !== next.players[i].id)) return next;
  const { players: p0, truck: t0, ...a } = before, { players: p1, truck: t1, ...b } = next;
  const d = diff(a, b), truck = diff(t0, t1), players = [];
  for (let i = 0; i < p1.length; i++) { const c = diff(p0[i], p1[i]); if (c) players.push({ id: p1[i].id, ...c }); }
  if (!d && !truck && !players.length) return null;
  const m = { t: 'r', ...d };
  if (truck) m.truck = truck;
  if (players.length) m.players = players;
  return m;
}

/** Applies `r` to the last whole state. Changed parts are new objects, so older ones can still be compared with. */
function mergeRound(before, { t, players = [], truck, ...rest }) {
  const byId = new Map(players.map((p) => [p.id, p]));
  return { ...before, ...rest, truck: { ...before.truck, ...truck }, players: before.players.map((p) => ({ ...p, ...byId.get(p.id) })) };
}
