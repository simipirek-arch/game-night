// What every player did in this match, and the moment of the round that everybody sees again at its end.
// Counts on events (`Game.emit`) and five times per second; reads the game, never changes it.
import { F, WEAPONS } from '../shared/defs.js';
import { dist, inPlay, isAlive, isBurrowed, isFoe, nameOf } from './actors.js';
import { BURNING, USED } from './gadgets.js';

const SAMPLE = 6;            // ticks between two looks at positions and flags
const CREW_MS = 1500;        // the crew of the truck is remembered this long after it was thrown out
export const FINAL_MS = 5000;   // a kill at most this old when the round ends is its final moment; clients keep 8 s
export const MULTI_MS = 6000;   // kills of one player with shorter gaps belong together
const SALE_MS = 3000;
const SETTLE_MS = 500;       // a second kill or sale of the same moment changes the message instead of making another one
const LONG = 45;             // metres from which a hit is told by its distance

/** Numbers of one player; 0 = never. `m` metres, `s` seconds. Documented in docs/MODES.md. */
export const FIELDS = [
  'kills', 'wildKills', 'knocked', 'downs', 'deaths', 'eventDeaths', 'revives', 'shots', 'hits', 'headshots', 'longest', 'damage', 'taken', 'mateDamage',
  'sold', 'soldValue', 'stolen', 'eaten', 'driveM', 'rideM', 'rolled', 'flips', 'runovers', 'lostPassengers', 'lostCargo', 'horns', 'quacks', 'airS', 'burrowS',
  'crouchS', 'stillS', 'lifeS', 'walkM', 'barrels', 'selfBlasts', 'traps', 'nets', 'burns', 'snacks', 'crates', 'spent', 'chats', 'bestMulti',
];
export function freshStats() {
  const s = { byKind: {}, killsBy: {} };
  for (const k of FIELDS) s[k] = 0;
  return s;
}
const add = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n; };
const fresh = () => ({ s: freshStats(), shot: false, pos: null, still: 0, life: 0, multi: 0, multiAt: -1e9, sale: 0, saleAt: -1e9, time: 0, as: {} });

// --- the moment of the round ---

/** How much a moment is worth seeing again. m = {k, d, n, head, money, boss, wild}. */
export function momentScore(m) {
  switch (m.k) {
    case 'multi': return 25 * m.n + (m.boss ? 40 : 0);
    case 'flip': return 34;
    case 'sale': return m.money >= 250 ? Math.min(48, m.money / 14) : 0;
    default: return (m.boss ? 60 : m.wild ? 3 : 12) + (m.d >= LONG ? 12 : 0) + (m.d ?? 0) * 0.3 + (m.head ? 4 : 0);
  }
}
/** What is shown at the end of a round: the last kill if it was just now, else the best moment. wiped = that kill ended the round. */
export function pickMoment({ last, best, now, wiped = false }) {
  if (last && now - last.at <= FINAL_MS) return { ...last, k: wiped ? 'final' : last.k === 'multi' ? 'multi' : 'last' };
  return best ?? null;
}

export function createStats(g) {
  const rows = new Map();   // player id -> row
  let crew = [], crewAt = -1e9; // ids on the truck, the driver first (or null)
  let last = null, best = null, news = null, serial = 0, sampledAt = g.now;

  const row = (id) => {
    if (!g.players.has(id)) return null;
    let r = rows.get(id);
    if (!r) rows.set(id, r = fresh());
    return r;
  };
  const live = () => g.match?.phase === 'live';
  const driver = () => (g.now - crewAt < CREW_MS ? crew[0] ?? null : null);

  function offer(m) {
    const score = momentScore(m);
    if (!(score > 0) || best && score <= best.score) return;
    best = { ...m, i: best && best.k === m.k && best.by === m.by && g.now - best.at < SETTLE_MS ? best.i : ++serial, score };
    news = best;
  }

  /** Somebody died or went down: numbers of both, and a moment. */
  function fell(a, byId, w) {
    const by = byId == null ? null : g.actor(byId), r = by && !by.wild && by !== a ? row(by.id) : null;
    const d = by && by !== a ? Math.round(dist(by.pos, a.pos)) : null;
    const m = { k: 'kill', at: Math.round(g.now), by: byId ?? null, id: a.id, byName: by ? nameOf(by) : undefined, name: nameOf(a), w: w ?? undefined, d: d ?? undefined, wild: a.wild || undefined, boss: a.boss || undefined, head: a.lastPart === 'head' || undefined };
    if (r) {
      if (a.wild) r.s.wildKills++;
      add(r.s.killsBy, w ?? 'other');
      if (w !== 'truck' && d > r.s.longest && WEAPONS[w]) r.s.longest = d;
      if (!a.wild || g.mode.id === 'coop') {
        r.multi = g.now - r.multiAt < MULTI_MS ? r.multi + 1 : 1;
        r.multiAt = g.now;
        if (r.multi > r.s.bestMulti) r.s.bestMulti = r.multi;
        if (r.multi > 1) { m.k = 'multi'; m.n = r.multi; }
      }
    }
    if (!a.wild || a.boss || g.mode.id === 'coop') last = { ...m, i: ++serial };
    offer(m);
  }

  const on = {
    kill(e) {
      const a = g.players.get(e.id), v = a && row(a.id);
      const k = e.by == null || e.by === e.id ? null : row(e.by);
      if (v) {
        v.s.deaths++;
        if (e.by == null && e.w && e.w !== 'trap' && e.w !== 'barrel' && e.w !== 'truck' && !WEAPONS[e.w]) v.s.eventDeaths++;
        v.life = 0;
        if (k) k.s.kills++;
        if (a.fellAt !== undefined) { a.fellAt = undefined; return; } // he was down before, that was the moment
        lostRider(a);
        fell(a, e.by, e.w);
      } else { const w = g.actor(e.id) ?? { id: e.id, wild: true, pos: gone.pos, name: e.name, boss: gone.boss, lastPart: gone.lastPart }; fell(w, e.by, e.w); }
    },
    down(e) {
      const a = g.players.get(e.id), v = row(e.id), k = e.by == null || e.by === e.id ? null : row(e.by);
      if (!v) return;
      v.s.downs++;
      if (k) k.s.knocked++;
      a.fellAt = g.now;
      lostRider(a);
      fell(a, e.by, e.w);
    },
    revive(e) { const a = g.players.get(e.id); if (a) a.fellAt = undefined; if (e.by !== e.id) { const r = row(e.by); if (r) r.s.revives++; } },
    shot(e) { const r = live() && row(e.id); if (r) { r.s.shots++; r.shot = true; } },
    proj(e) { const r = live() && WEAPONS[e.w] && WEAPONS[e.w].cat !== 'výbušniny' && row(e.by); if (r) { r.s.shots++; r.shot = true; } },
    sold(e) {
      const r = e.by == null ? null : row(e.by);
      if (!r) return;
      r.s.sold++;
      r.s.soldValue += e.money;
      r.sale = g.now - r.saleAt < SALE_MS ? r.sale + e.money : e.money;
      r.saleAt = g.now;
      offer({ k: 'sale', at: Math.round(g.now), by: e.by, id: null, byName: nameOf(g.players.get(e.by)), money: r.sale });
    },
    stolen(e) { const r = row(e.by); if (r) r.s.stolen++; },
    eaten(e) { const r = row(e.by); if (r) r.s.eaten++; },
    eject() { const r = row(driver()); if (r) r.s.lostCargo++; },
    flip(e) {
      const by = e.by == null ? null : g.actor(e.by), r = by && row(by.id), d = row(driver());
      if (r && by.id !== driver()) r.s.flips++;
      if (d) { d.s.rolled++; d.s.lostPassengers += crew.filter((id, i) => i && id != null).length; }
      if (by) offer({ k: 'flip', at: Math.round(g.now), by: by.id, id: driver(), byName: nameOf(by), name: g.players.get(driver())?.name });
      crew = [];
    },
    runover(e) { const r = e.by == null ? null : row(e.by); if (r) r.s.runovers++; },
    quack(e) { const p = g.players.get(e.id), r = row(e.id); if (r) r.s[p.seat === 0 ? 'horns' : 'quacks']++; },
    root(e) { const r = row(e.id); if (r) r.s[e.k === 'trap' ? 'traps' : 'nets']++; },
    burn(e) { const r = e.time > 0 && row(e.id); if (r) r.s.burns++; },
    gad(e) {
      const x = g.gadgets.list[e.i];
      if (x?.type === 'barrel' && e.s === BURNING) { const r = x.by && row(x.by.id); if (r) r.s.barrels++; } else if (e.s === USED && e.by != null) {
        const r = row(e.by);
        if (r) r.s[x?.type === 'crate' ? 'crates' : 'snacks']++;
      }
    },
    chat(e) { const r = row(e.id); if (r) r.s.chats++; },
  };
  /** Shot off the truck while somebody else drove. */
  function lostRider(a) {
    const d = driver();
    if (d !== null && d !== a.id && a.exitAt === g.now && crew.includes(a.id)) { const r = row(d); if (r) r.s.lostPassengers++; }
  }
  const gone = { pos: [0, 0, 0], boss: false, lastPart: null }; // the wild animal that was hit last; the news of its death comes after it left the map

  const api = {
    rows, get best() { return best; }, get last() { return last; },
    event(e) { const fn = on[e.t]; if (fn) fn(e); },
    /** After damage was dealt. blast = by an explosion. */
    hit(a, by, amt, w, part, blast) {
      a.lastPart = part;
      if (a.wild) { gone.pos = a.pos; gone.boss = a.boss === true; gone.lastPart = part; }
      const v = a.wild ? null : row(a.id), r = by && !by.wild ? row(by.id) : null;
      if (v) v.s.taken += amt;
      if (!r) return;
      if (by === a) { if (blast) r.s.selfBlasts++; return; }
      if (!isFoe(g, by, a)) { r.s.mateDamage += amt; if (blast) r.s.selfBlasts++; return; }
      r.s.damage += amt;
      add(r.s.byKind, w ?? 'other', amt);
      if (blast || part === 'burn') return;
      if (r.shot && WEAPONS[w]) { r.shot = false; r.s.hits++; }
      if (part === 'head') r.s.headshots++;
    },
    /** Seconds in this match, and in which body: for the lifetime profile (server/party.js). */
    played(id) { const r = row(id); return { time: r?.time ?? 0, as: r?.as ?? {} }; },
    spend(p, price) { const r = row(p.id); if (r) r.s.spent += price; },
    /** Somebody new in the slot of a player who left. */
    join(p) { rows.delete(p.id); p.fellAt = undefined; },
    step() {
      if (news && g.now - news.at >= SETTLE_MS) { const { score, ...m } = news; news = null; g.emit({ t: 'moment', ...m }); }
      if (g.tick % SAMPLE) return;
      const { truck } = g, dt = Math.min(0.5, (g.now - sampledAt) / 1000), moving = live();
      sampledAt = g.now;
      if (truck.seats[0] != null || truck.seats[1] != null || truck.seats[2] != null || truck.seats[3] != null) { crew = [...truck.seats]; crewAt = g.now; }
      if (g.match.phase !== 'matchEnd') for (const p of g.players.values()) if (p.online) row(p.id).time += dt;
      if (!moving) return;
      const speed = Math.hypot(truck.vel[0], truck.vel[2]);
      for (const p of g.players.values()) {
        if (!inPlay(p)) continue;
        const r = row(p.id), { s } = r;
        add(r.as, p.role === 'hunter' ? 'hunter' : p.species, dt);
        if (p.seat !== null) { if (speed > 0.5) s[p.seat === 0 ? 'driveM' : 'rideM'] += speed * dt; r.pos = null; r.still = 0; } else if (isAlive(p)) {
          const under = isBurrowed(p), l = r.pos ? Math.hypot(p.pos[0] - r.pos[0], p.pos[2] - r.pos[2]) : 0;
          if (under) s.burrowS += dt; else if (!(p.flags & F.GROUND)) s.airS += dt;
          if (p.flags & F.CROUCH) s.crouchS += dt;
          if (l < 6) s.walkM += l;
          r.still = l < 0.15 && r.pos ? r.still + dt : 0;
          if (r.still > s.stillS) s.stillS = r.still;
          r.pos = r.pos ?? [0, 0, 0];
          r.pos[0] = p.pos[0]; r.pos[2] = p.pos[2];
        }
        if (isAlive(p)) { r.life += dt; if (r.life > s.lifeS) s.lifeS = r.life; }
      }
    },
    /** A new phase. Returns what everybody should see again when the hunt has just ended, else undefined. wiped = its last kill ended it. */
    phase(next, wiped) {
      if (next === 'live') { last = best = news = null; for (const r of rows.values()) { r.life = r.still = 0; r.pos = null; r.multi = 0; } for (const p of g.players.values()) p.fellAt = undefined; crew = []; return undefined; }
      if (!live()) return undefined;
      const m = pickMoment({ last, best, now: g.now, wiped });
      last = best = news = null;
      if (!m) return undefined;
      const { score, ...shown } = m;
      return shown;
    },
    /** {playerId: {...}} of everybody who is still here, rounded. */
    totals() {
      const out = {};
      for (const p of g.players.values()) {
        const { s } = row(p.id), o = out[p.id] = { accuracy: s.shots ? Math.min(100, Math.round(s.hits / s.shots * 100)) : 0, byKind: {}, killsBy: { ...s.killsBy } };
        for (const k of FIELDS) o[k] = Math.round(s[k]);
        for (const k in s.byKind) o.byKind[k] = Math.round(s.byKind[k]);
        o.money = Math.round(p.money);
      }
      return out;
    },
  };
  return api;
}
