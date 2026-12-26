// Hunters together against waves of the computer's animals, each wave with its own goal, the bear Brumla at the end.
import { ANIMALS, BOSS, COOP_MODE, EVENTS, HUNTER } from '../../shared/defs.js';
import { nameOf } from '../actors.js';
import { addWild, clearWildlife, populate, removeWild } from '../ai.js';
import { dropCarried, putInBed, spawnCarcass } from '../carcasses.js';
import { knockDown, push } from '../combat.js';
import { refillAmmo, resetEconomy } from '../economy.js';
import { planEvents, startEvent } from '../events.js';
import { isBeingRevived } from '../holds.js';
import { isOpenSpot, placeTruck, resetTruck } from '../truck.js';
import { hiddenSpot, useZone } from '../zones.js';
import { spawnBrumla, brumlaState, brumlaScale } from './brumla.js';
import { around, assists, farSpot, setPhase, settle, spawnHunter } from './common.js';

const T = COOP_MODE, WAVES = T.waves;
const all = (g) => [...g.players.values()];
const fighters = (g) => all(g).filter((p) => around(g, p));
const scaled = ([base, per], n) => Math.max(1, Math.round(base + per * n));
const waveOf = (m) => WAVES[m.round - 1];
/** Ids of the pieces of cargo that nobody has eaten, on the bed or lying about. */
const cargoLeft = (g) => g.match.saved + g.match.cargo.filter((id) => g.carcasses.has(id)).length;

// --- waves ---

/** Break before wave n: everybody is back on his feet, the shop is open. */
function rest(g, n, seconds, reason) {
  const m = g.match, wiped = m.phase === 'live' && !m.queue.length && g.wildlife.size === 0;
  clearWildlife(g);
  g.projectiles.clear();
  m.round = n;
  m.event = null; // it begins with the wave
  m.queue = [];
  const soon = g.plan[n - 1]?.event;
  if (soon && soon !== WAVES[n - 1].event) g.emit({ t: 'msg', m: `Pro další vlnu se chystá: ${EVENTS[soon].name}.` });
  const moved = useZone(g, Math.floor((n - 1) / 2)); // two waves in each district
  if (moved) moveCamp(g, n);
  let i = 0;
  for (const p of g.players.values()) {
    settle(g, p);
    if (moved && p.st === 'alive') { spawnHunter(g, p, i++); continue; }
    if (p.st === 'alive') { p.hp = p.maxHp; refillAmmo(p); } else spawnHunter(g, p, i++);
  }
  setPhase(g, 'prep', seconds, { reason, wiped });
}

/** The next waves come somewhere else: truck, cargo and people go there in the break. */
function moveCamp(g, n) {
  if (n === 1) { resetTruck(g.truck, g.map, g.world); return; }
  const { x, z, yaw } = g.map.truck, hp = g.truck.hp;
  for (const p of g.players.values()) dropCarried(g, p);
  placeTruck(g, x, z, yaw);
  g.truck.hp = Math.max(hp, g.truck.maxHp * 0.6);
  g.emit({ t: 'msg', m: `Další vlny přijdou jinde. Přesun: ${g.zone.name}.` });
}

function startWave(g) {
  const m = g.match, w = waveOf(m), n = Math.max(1, fighters(g).length), more = 1 + m.failed * T.failGrowth;
  Object.assign(m, { aloneAt: null, aloneUsed: false, have: 0, killed: 0, cargo: [], saved: 0, shopHp: 100, bossId: null, nextAt: 0, shopSaid: 0 });
  startEvent(g, m.round - 1, w.time);
  m.queue = w.herd.flatMap(([species, base, per, opts = {}]) => Array.from({ length: Math.round((base + per * n) * more) }, () => ({ species, ...opts })));
  // One kind after another would be dull.
  for (let i = m.queue.length - 1; i > 0; i--) { const j = Math.floor(g.random() * (i + 1)); [m.queue[i], m.queue[j]] = [m.queue[j], m.queue[i]]; }
  m.need = w.goal === 'deliver' ? scaled(w.need, n) : w.goal === 'cargo' ? w.keep : w.goal === 'boss' ? 1 : m.queue.length;
  for (const c of g.carcasses.values()) if (c.where === 'ground') { g.carcasses.delete(c.id); g.dirtyC = true; } // nobody wanted them in the break
  if (w.goal === 'cargo') loadCargo(g, w.cargo);
  setPhase(g, 'live', w.time);
  if (w.goal === 'boss') m.bossId = spawnBrumla(g, n, hiddenSpot(g, all(g), [45, 75]) ?? farSpot(g, g.map.spawns.animals, all(g))).id;
}

/** The truck with the cargo stands in the open, a bit away from the shop. */
function loadCargo(g, count) {
  const { shop } = g.map;
  let best = null, score = Infinity;
  for (let i = 0; i < 48; i++) {
    const a = i * 2.4, r = 20 + i * 0.5, x = shop.x + Math.cos(a) * r, z = shop.z + Math.sin(a) * r;
    if (i < score && isOpenSpot(g, x, z)) { score = i; best = [x, z]; }
  }
  if (best) placeTruck(g, best[0], best[1]);
  for (const s of ['boar', 'wolf', 'rabbit', 'duck', 'boar', 'wolf'].slice(0, count)) { const c = putInBed(g, s); if (c) g.match.cargo.push(c.id); }
}

/** Sends the next animals in, a few at a time and never too many at once. */
function feed(g) {
  const m = g.match;
  if (!m.queue.length || g.now < m.nextAt || g.wildlife.size >= T.maxAlive) return;
  const next = m.queue.shift();
  // Whoever comes for the shop or the truck comes from one side, as a herd.
  if (!m.herdAt || g.now > m.herdUntil) { m.herdAt = hiddenSpot(g, all(g), [50, 90]) ?? farSpot(g, g.map.spawns.animals, all(g), 45); m.herdUntil = g.now + 12000; }
  const s = next.orders ? m.herdAt : hiddenSpot(g, all(g), [45, 95], g.world.map.spawns.wildlife) ?? farSpot(g, g.map.spawns.wildlife, all(g), 60);
  addWild(g, next.species, [s.x + (g.random() - 0.5) * 3, 0, s.z + (g.random() - 0.5) * 3], { arm: next.arm ?? null, orders: next.orders ?? null });
  m.nextAt = g.now + (m.queue.length % 4 ? 250 : 5000);
}

function endWave(g, won, text) {
  const m = g.match, w = waveOf(m), pay = won ? T.waveMoney : T.failMoney;
  m.results.push(won);
  if (!won) m.failed++;
  for (const p of g.players.values()) p.money += pay;
  g.emit({ t: 'msg', m: `${won ? 'Splněno' : 'Nesplněno'}: ${w.name}. ${text} Každý má ${pay} $.` });
  rest(g, m.round + 1, T.breakTime, text);
}

function endMatch(g, won, reason) {
  const m = g.match, minutes = Math.round((g.now - m.startedAt) / 60000), n = m.results.filter(Boolean).length + (won ? 1 : 0);
  for (const p of g.players.values()) settle(g, p);
  setPhase(g, 'matchEnd', T.matchEndTime, { winner: won ? 'hunters' : 'wild', reason, wiped: g.now < m.endsAt });
  m.end = {
    title: won ? 'Brumla je v guláši. Vyhráli jste!' : 'Zvěř vyhrála!', won, sub: reason, winners: won ? all(g).map((p) => p.id) : [],
    stats: [['Vlna', `${m.round} z ${WAVES.length}`], ['Splněné úkoly', n], ['Ulovená zvěř', m.kills], ['Prodané úlovky', m.sales], ['Oživení', m.revives], ['Čas', `${minutes} min`]],
  };
}

/** The only hunter on the map lies on the ground: once per wave he gets up without help. Returns whether he is about to. */
function getUpAlone(g, p) {
  const m = g.match, { time, push: force, range } = T.alone;
  if (p.st !== 'down') { m.aloneAt = null; return false; }
  if (m.aloneUsed) return false;
  if (m.aloneAt === null) { m.aloneAt = g.now + time * 1000; g.emit({ t: 'msg', m: 'Nikdo ti nepomůže, zvedáš se sám. V téhle vlně to jde jen jednou!' }); }
  if (g.now < m.aloneAt) return true;
  m.aloneUsed = true; m.aloneAt = null;
  Object.assign(p, { st: 'alive', hp: HUNTER.reviveHp, downUntil: null, downedBy: null, hurtAt: g.now });
  for (const w of g.wildlife.values()) {
    const x = w.pos[0] - p.pos[0], z = w.pos[2] - p.pos[2], l = Math.hypot(x, z);
    if (l < range) push(g, w, [x / (l || 1) * force, 4, z / (l || 1) * force]);
  }
  g.dirtyR = true;
  g.emit({ t: 'revive', id: p.id, by: p.id });
  return true;
}

function checkLive(g) {
  const m = g.match, w = waveOf(m);
  for (const p of g.players.values()) if (p.st === 'down' && g.now >= p.downUntil && !isBeingRevived(g, p)) die(g, p);
  const team = fighters(g).filter((p) => p.st !== 'spectate');
  if (team.length === 1 && getUpAlone(g, team[0])) return;
  if (team.length && !team.some((p) => p.st === 'alive')) {
    for (const p of team) if (p.st === 'down') die(g, p);
    endMatch(g, false, `Ve vlně ${m.round} nezůstal nikdo na nohou.`);
    return;
  }
  feed(g);
  const time = g.now >= m.endsAt, clear = !m.queue.length && g.wildlife.size === 0;
  switch (w.goal) {
    case 'deliver': if (m.have >= m.need) endWave(g, true, 'Obchod má plno.'); else if (time) endWave(g, false, 'Čas vypršel.'); break;
    case 'kill': if (clear) endWave(g, true, 'Vzduch je čistý.'); else if (time) endWave(g, false, 'Čas vypršel.'); break;
    case 'shop': if (m.shopHp <= 0) endWave(g, false, 'Obchod je na třísky.'); else if (clear || time) endWave(g, true, 'Obchod stojí.'); break;
    case 'cargo': {
      const left = cargoLeft(g);
      if (left !== m.have) { m.have = left; g.dirtyR = true; }
      if (left < m.need) endWave(g, false, 'Vlci sežrali náklad.'); else if (clear || time) endWave(g, true, `Zbylo ${left} z ${w.cargo} úlovků.`);
      break;
    }
    case 'boss': if (time) endMatch(g, false, 'Brumla se najedl a odešel spát.'); break;
  }
}

function objective(g) {
  const m = g.match, w = waveOf(m), live = m.phase === 'live';
  if (m.phase !== 'live' && m.phase !== 'prep') return null;
  if (!live) return { text: `Další vlna: ${w.name}. ${w.desc}`, have: 0, need: 0 };
  switch (w.goal) {
    case 'deliver': return { text: 'Doneste úlovky k obchodu', have: m.have, need: m.need };
    case 'kill': return { text: 'Sestřelte letku', have: m.killed, need: m.need };
    case 'shop': return { text: `Ubraňte obchod (${Math.ceil(m.shopHp)} %)`, have: m.killed, need: m.need };
    case 'cargo': return { text: `Ubraňte náklad na korbě (aspoň ${w.keep})`, have: m.have, need: w.cargo };
    default: return { text: 'Složte Brumlu, než vyprší čas', have: 0, need: 0 };
  }
}

// --- lives ---

function die(g, p) {
  const d = p.downedBy;
  Object.assign(p, { st: 'dead', downUntil: null, lives: 0 });
  p.deaths++;
  g.dirtyR = true;
  g.emit({ t: 'kill', id: p.id, by: d.by, w: d.w, name: p.name, byName: d.byName });
}

function kill(g, a, by, w) {
  const m = g.match, p = by && !by.wild ? by : null;
  if (!a.wild) { dropCarried(g, a); knockDown(g, a, by, w); return; }
  spawnCarcass(g, a);
  m.kills++;
  m.killed++;
  if (p) { p.kills++; p.pts += a.id === m.bossId ? T.bossPoints : T.killPoints; p.money += T.killMoney; }
  const species = a.species, last = a.id === m.bossId;
  assistsOf(g, a, p);
  removeWild(g, a);
  if (waveOf(m).endless) { m.queue.push({ species, arm: a.arm, orders: a.orders }); m.nextAt = Math.max(m.nextAt, g.now + 4000); }
  g.dirtyR = true;
  g.emit({ t: 'kill', id: a.id, by: by?.id ?? null, w, name: nameOf(a), byName: by ? nameOf(by) : undefined });
  if (last) endMatch(g, true, `Poslední ránu mu dal ${p?.name ?? 'někdo'}.`);
}
function assistsOf(g, a, killer) { if (a.hurtBy) assists(g, a, killer, 10, () => T.killMoney / 2); }

export default {
  id: T.id,
  rules: { wildlife: 0, boss: false, eatTime: T.eatTime, prepTime: T.firstBreak, busyBreak: true },

  start(g) {
    g.match = { score: { A: 0, B: 0 }, half: 1, round: 1, hunters: 'A', event: null, results: [], failed: 0, kills: 0, sales: 0, revives: 0, queue: [], cargo: [], saved: 0, startedAt: g.now };
    g.plan = planEvents(g, WAVES.length, WAVES.map((w) => w.event));
    for (const p of g.players.values()) { p.role = 'hunter'; resetEconomy(p, T.startMoney); }
    populate(g); // only the shared state of the herd, there is no free wildlife
    rest(g, 1, T.firstBreak);
  },

  tick(g) {
    const m = g.match;
    if (m.phase === 'live') checkLive(g);
    else if (g.now >= m.endsAt) { if (m.phase === 'prep') startWave(g); else g.finished = true; }
  },
  resume(g, away) { g.match.startedAt += away; if (g.match.nextAt) g.match.nextAt += away; },

  /** Whoever comes late gets a bit of what the others have earned, and may fight at once. */
  join(g, p) {
    p.role = 'hunter';
    resetEconomy(p, T.startMoney + T.lateMoney * (g.match.round - 1));
    if (g.match.phase === 'matchEnd') p.st = 'spectate'; else spawnHunter(g, p, g.players.size - 1);
    p.maxHp = Math.max(p.maxHp, HUNTER.hp);
  },
  leave(g) { g.dirtyR = true; },

  teamOf: () => 'A',
  label: ({ match: m }) => ({ prep: `Přestávka před vlnou ${m.round}`, matchEnd: 'Konec lovu' }[m.phase] ?? `Vlna ${m.round} z ${WAVES.length}`),
  state(g) {
    const m = g.match, w = waveOf(m);
    return { objective: objective(g), wave: { n: m.round, of: WAVES.length, name: w.name, desc: w.desc, left: m.phase === 'live' ? m.queue.length + g.wildlife.size : 0 }, boss: brumlaState(g), end: m.end };
  },

  damageScale(g, by, to, w, part) {
    if (by.wild && to.wild) return 0;
    if (to.boss) return brumlaScale(g, to, w, part);
    if (by.boss) return w === 'dynamite' ? brumlaScale(g, by, 'own') : 1;
    return by.wild || to.wild ? 1 : T.friendlyFire;
  },
  onDefeat: kill,
  onDamage(g, a, by) { if (a.wild && !by.wild) (a.hurtBy ??= new Map()).set(by.id, g.now); },
  bountyOf: () => 0,
  onFlip() {},
  onRevive(g, t, p) { p.pts += T.revivePoints; g.match.revives++; },
  onSiege(g, w, amt) {
    const m = g.match;
    if (m.phase !== 'live' || waveOf(m).goal !== 'shop') return;
    m.shopHp = Math.max(0, m.shopHp - amt * 100 / T.shopHp);
    g.dirtyR = true;
    for (const k of [75, 50, 25]) if (m.shopHp <= k && !(m.shopSaid && m.shopSaid <= k)) { m.shopSaid = k; g.emit({ t: 'msg', m: `Obchod má už jen ${k} %!` }); }
  },
  onSale(g, c, by) {
    const m = g.match, money = Math.round(ANIMALS[c.s].value * (c.boss ? BOSS.value : 1) * (c.share ?? 1)), n = g.players.size || 1;
    for (const p of g.players.values()) p.money += Math.round(money / n);
    m.score.A += T.salePoints;
    m.sales++;
    if (m.phase === 'live' && waveOf(m).goal === 'deliver') m.have++;
    if (m.cargo.includes(c.id)) m.saved++;
    if (by) { by.sold++; by.pts += T.salePoints; }
    g.dirtyR = true;
    g.emit({ t: 'sold', by: by?.id ?? null, money, pts: T.salePoints, s: c.s });
  },
  onEaten() {},
};
