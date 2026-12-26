// The last seconds of the match as the server sent them: a ring of typed arrays, filled without making garbage.
const FIELDS = 9;            // id, x, y, z, yaw, pitch, flags, w, meta
const TRUCK = 9;             // the row of the snapshot and `flipped`

/** Role, species and state of an actor in one number. kind 0 = hunter, else 1 + index of the species; st 0 alive, 1 down, 2 anything else. */
export const packMeta = (kind, st, seat, arm = 0, boss = false, gold = false) => st | (seat == null ? 0 : seat + 1) << 2 | kind << 5 | (boss ? 512 : 0) | (gold ? 1024 : 0) | arm << 11;
export const metaKind = (m) => m >> 5 & 15;
export const metaState = (m) => m & 3;
export const metaSeat = (m) => { const s = m >> 2 & 7; return s ? s - 1 : null; };
export const metaArm = (m) => m >> 11;
export const metaBoss = (m) => (m & 512) !== 0;
export const metaGold = (m) => (m & 1024) !== 0;

/** 256 snapshots are 8.5 s at 30 Hz. More actors than fit are left out: players come first in a snapshot. */
export function createRecording({ frames = 256, actors = 40, events = 256 } = {}) {
  const ts = new Float64Array(frames), counts = new Uint8Array(frames), rows = new Float32Array(frames * actors * FIELDS), trucks = new Float32Array(frames * TRUCK);
  const evTs = new Float64Array(events), evs = new Array(events).fill(null);
  let head = 0, count = 0, evHead = 0, evCount = 0;
  const slot = (i) => (head - count + i + frames) % frames, evSlot = (i) => (evHead - evCount + i + events) % events;

  const rec = {
    get count() { return count; }, get events() { return evCount; },
    get from() { return count ? ts[slot(0)] : Infinity; }, get to() { return count ? ts[slot(count - 1)] : -Infinity; },
    /** list = rows of a snapshot, tr = its truck row or null, meta(row) = packMeta of that actor. */
    frame(t, list, tr, flipped, meta) {
      if (count && t <= rec.to) return;
      const f = head, n = Math.min(list.length, actors);
      ts[f] = t; counts[f] = n;
      for (let i = 0; i < n; i++) {
        const r = list[i], o = (f * actors + i) * FIELDS;
        for (let k = 0; k < 8; k++) rows[o + k] = r[k];
        rows[o + 8] = meta(r);
      }
      for (let k = 0; k < 8; k++) trucks[f * TRUCK + k] = tr ? tr[k] : 0;
      trucks[f * TRUCK + 8] = tr ? flipped ? 2 : 1 : 0;
      head = (head + 1) % frames;
      if (count < frames) count++;
    },
    event(t, e) {
      evTs[evHead] = t; evs[evHead] = e;
      evHead = (evHead + 1) % events;
      if (evCount < events) evCount++;
    },
    clear() { head = count = evHead = evCount = 0; evs.fill(null); },
    /** i = 0 is the oldest one. */
    time: (i) => ts[slot(i)],
    size: (i) => counts[slot(i)],
    row(i, j, out) { const o = (slot(i) * actors + j) * FIELDS; for (let k = 0; k < FIELDS; k++) out[k] = rows[o + k]; return out; },
    /** Row of the truck, out[8] = 1 on its wheels, 2 on its roof, 0 not known. */
    truck(i, out) { const o = slot(i) * TRUCK; for (let k = 0; k < TRUCK; k++) out[k] = trucks[o + k]; return out; },
    eventTime: (i) => evTs[evSlot(i)],
    getEvent: (i) => evs[evSlot(i)],
    /** Row of an actor at the last snapshot up to t in which it is, or its first one after t. Null when it never is. */
    find(id, t, out) {
      let best = -1, at = -1;
      for (let i = 0; i < count; i++) {
        const f = slot(i);
        if (ts[f] > t && best >= 0) break;
        for (let j = 0; j < counts[f]; j++) if (rows[(f * actors + j) * FIELDS] === id) { best = i; at = j; break; }
      }
      return best < 0 ? null : rec.row(best, at, out);
    },
    /** The longest time without a snapshot between t0 and t1, Infinity when they do not reach that far. */
    gap(t0, t1) {
      if (!(rec.from <= t0 && rec.to >= t1)) return Infinity;
      let most = 0;
      for (let i = 1; i < count; i++) if (rec.time(i) > t0 && rec.time(i - 1) < t1) most = Math.max(most, rec.time(i) - rec.time(i - 1));
      return most;
    },
    /** Takes over what `from` holds between t0 and t1. */
    copy(from, t0, t1) {
      rec.clear();
      const { data } = from;
      for (let i = 0; i < from.count; i++) {
        const t = from.time(i), s = from.slot(i), f = head;
        if (t < t0 || t > t1) continue;
        ts[f] = t; counts[f] = data.counts[s];
        rows.set(data.rows.subarray(s * actors * FIELDS, (s + 1) * actors * FIELDS), f * actors * FIELDS);
        trucks.set(data.trucks.subarray(s * TRUCK, (s + 1) * TRUCK), f * TRUCK);
        head = (head + 1) % frames; count++;
      }
      for (let i = 0; i < from.events; i++) { const t = from.eventTime(i); if (t >= t0 && t <= t1) rec.event(t, from.getEvent(i)); }
    },
    slot, data: { counts, rows, trucks },
  };
  return rec;
}

const SLOW_BEFORE = 550, SLOW_AFTER = 250, TAIL = 500, SLOW = 0.36, TAIL_SPEED = 0.55; // ms of the match around the moment, speeds
const LEAD = { final: 2200, last: 2200, kill: 2200, multi: 5600, sale: 2600, flip: 2400 };
/**
 * Course of a replay: {from, at, to (server ms), parts: [{to, speed}], real (seconds)}, or null when the recording lacks the moment.
 * first = time of the first kill of a series.
 */
export function planReplay(m, from, to, first = m.at) {
  if (!(from < m.at - 500) || !(to >= m.at)) return null;
  const start = Math.max(from, m.k === 'multi' ? Math.max(m.at - LEAD.multi, Math.min(first - 900, m.at - LEAD.final)) : m.at - (LEAD[m.k] ?? 2200));
  const slow = m.at - SLOW_BEFORE, end = m.at + SLOW_AFTER + TAIL, pre = Math.max(0, slow - start) / 1000;
  const speed = Math.max(0.85, pre / 2.1);
  const parts = [{ to: slow, speed }, { to: m.at + SLOW_AFTER, speed: SLOW }, { to: end, speed: TAIL_SPEED }];
  let real = 0, t = start;
  for (const p of parts) { real += Math.max(0, p.to - t) / 1000 / p.speed; t = Math.max(t, p.to); }
  return { from: start, at: m.at, to: end, parts, real };
}
/** Time of the match and speed after `s` real seconds. */
export function replayClock(plan, s, out) {
  let t = plan.from;
  for (const p of plan.parts) {
    const need = Math.max(0, p.to - t) / 1000 / p.speed;
    if (s < need) { out.t = t + s * 1000 * p.speed; out.speed = p.speed; return out; }
    s -= need; t = Math.max(t, p.to);
  }
  out.t = plan.to; out.speed = 0;
  return out;
}
