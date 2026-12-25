// Hunters against animals: two halves, the teams swap roles in between.
import { ANIMALS, ANIMAL_MONEY, BOSS, EVENTS, HUNTER, TEAM_MODE } from '../../shared/defs.js';
import { isAlive, isHunter, nameOf } from '../actors.js';
import { spawnCarcass, dropCarried, stopEating } from '../carcasses.js';
import { knockDown } from '../combat.js';
import { cancelHold, isBeingRevived } from '../holds.js';
import { maxHpOf, refillAmmo, resetEconomy } from '../economy.js';
import { populate, removeWild } from '../ai.js';
import { resetTruck } from '../truck.js';
import { endSpecial } from '../specials.js';
import { endArms } from '../arms.js';
import { endEffects } from '../effects.js';

const T = TEAM_MODE;
const FRIENDLY_FIRE = 0.5;
const DROP_GRACE = 10_000; // ms in which a lost connection does not decide the round
const other = (team) => (team === 'A' ? 'B' : 'A');
const side = (g, role) => [...g.players.values()].filter((p) => p.role === role);

function setPhase(g, phase, seconds, extra = {}) {
  Object.assign(g.match, { phase, endsAt: g.now + seconds * 1000, reason: undefined, winner: undefined }, extra);
  g.dirtyR = true;
}

function startHalf(g, half) {
  g.match.half = half;
  g.match.round = 1;
  g.match.hunters = half === 1 ? 'A' : 'B';
  g.truck.up = { engine: 0, armor: 0, rails: 0 };
  for (const p of g.players.values()) {
    p.role = p.team === g.match.hunters ? 'hunter' : 'animal';
    resetEconomy(p, isHunter(p) ? T.startMoney : ANIMAL_MONEY.start);
  }
  g.match.lastEvent = null;
  for (const p of g.players.values()) p.sales = 0;
  startRound(g);
}

/** Every round but the first of a half has something special, never the same twice in a row. */
function drawEvent(g) {
  const m = g.match, ids = Object.keys(EVENTS).filter((id) => id !== m.lastEvent);
  m.lastEvent = m.round > 1 ? ids[Math.floor(g.random() * ids.length) % ids.length] : null;
  m.event = m.lastEvent && { id: m.lastEvent, name: EVENTS[m.lastEvent].name, desc: EVENTS[m.lastEvent].desc };
}

function startRound(g) {
  drawEvent(g);
  for (const p of g.players.values()) { endArms(g, p); endEffects(g, p); }
  g.projectiles.clear();
  g.carcasses.clear();
  g.dirtyC = true;
  resetTruck(g.truck, g.map, g.world);
  let i = 0;
  for (const p of g.players.values()) {
    p.carry = p.seat = p.hold = null;
    if (isHunter(p)) spawnHunter(g, p, i++);
    else { p.lives = g.settings.animalLives; spawnAnimal(g, p); }
  }
  populate(g);
  setPhase(g, 'prep', T.prepTime);
}

function revive(g, p, maxHp) {
  endSpecial(g, p);
  endArms(g, p);
  endEffects(g, p);
  p.hurtBy.clear();
  p.spawnedAt = g.now;
  Object.assign(p, { st: 'alive', maxHp, hp: maxHp, downUntil: null, respawnAt: null, downedBy: null, moveHit: null, fire: {} });
  g.dirtyR = true;
}
function spawnHunter(g, p, i) {
  const list = g.map.spawns.hunters, s = list[i % list.length];
  p.lives = 1;
  refillAmmo(p);
  revive(g, p, maxHpOf(p));
  g.placeAt(p, s);
}
/** Animals appear at a random spot among those farthest from the hunters. */
function spawnAnimal(g, p) {
  const hunters = side(g, 'hunter').filter(isAlive), animals = side(g, 'animal').filter((a) => a !== p && isAlive(a));
  const near = (s, list) => list.reduce((d, h) => Math.min(d, Math.hypot(h.pos[0] - s.x, h.pos[2] - s.z)), 80);
  const ranked = g.map.spawns.animals
    .map((s) => ({ s, d: near(s, hunters) + Math.min(near(s, animals), 8) * 3 + g.random() * 20 }))
    .sort((a, b) => b.d - a.d);
  p.species = p.nextSpecies;
  revive(g, p, ANIMALS[p.species].hp);
  g.placeAt(p, ranked[0].s);
}

function endRound(g, reason, winner) {
  for (const p of g.players.values()) { cancelHold(g, p); stopEating(g, p); endSpecial(g, p); endArms(g, p); endEffects(g, p); }
  setPhase(g, 'roundEnd', T.roundEndTime, { reason, winner });
}

function checkLive(g) {
  const hunters = side(g, 'hunter'), animals = side(g, 'animal');
  for (const p of hunters) if (p.st === 'down' && g.now >= p.downUntil && !isBeingRevived(g, p)) killHunter(g, p);
  for (const p of animals) if (p.st === 'dead' && p.respawnAt !== null && g.now >= p.respawnAt) spawnAnimal(g, p);

  const m = g.match;
  // Players who joined late or dropped out do not decide the round; a short dropout changes nothing.
  const around = (p) => p.online || g.now - p.goneAt < DROP_GRACE;
  const fielded = hunters.filter((p) => p.st !== 'spectate' && around(p));
  if (fielded.length && !fielded.some((p) => p.st === 'alive')) {
    for (const p of fielded) if (p.st === 'down') killHunter(g, p);
    endRound(g, 'Všichni lovci jsou vyřízení!', other(m.hunters));
    return;
  }
  const prey = animals.filter(around);
  if (prey.length && prey.every((p) => p.lives <= 0)) {
    m.score[m.hunters] += T.wipeBonus;
    endRound(g, `Zvěř je vyhubená! Bonus ${T.wipeBonus} bodů.`, m.hunters);
    return;
  }
  if (g.now >= m.endsAt) endRound(g, 'Čas vypršel.');
}

/** Everybody but the killer who hurt a in the last seconds: a point in the table and some money. */
function assists(g, a, killer) {
  const helped = [];
  for (const [id, at] of a.hurtBy) {
    const p = g.players.get(id);
    if (!p || p === killer || p.role === a.role || g.now - at > T.assistTime * 1000) continue;
    p.assists++;
    p.money += isHunter(p) ? T.assistMoney : ANIMAL_MONEY.assist;
    helped.push(id);
  }
  a.hurtBy.clear();
  return helped.length ? helped : undefined;
}

/** The hunter who has sold the most in this half; the one who got there first when it is a tie. */
function bestSeller(g) {
  const m = g.match, old = g.players.get(m.wanted);
  let best = old && isHunter(old) && old.sales > 0 ? old : null;
  for (const p of g.players.values()) if (isHunter(p) && p.sales > (best?.sales ?? 0)) best = p;
  m.wanted = best?.id ?? null;
  return m.wanted;
}

function killHunter(g, p) {
  const d = p.downedBy;
  p.st = 'dead';
  p.downUntil = null;
  p.lives = 0;
  p.deaths++;
  g.dirtyR = true;
  const by = g.players.get(d.by);
  if (by && by.role === 'animal') { by.kills++; by.pts += T.killPoints; by.money += ANIMAL_MONEY.kill + bountyOf(g, p); }
  g.emit({ t: 'kill', id: p.id, by: d.by, w: d.w, name: p.name, byName: d.byName, as: d.as });
}

function killAnimal(g, a, by, w) {
  const m = g.match;
  spawnCarcass(g, a);
  a.st = 'dead';
  const hunter = by && isHunter(by) ? by : null;
  if (hunter) hunter.money += a.wild ? T.wildKillMoney : T.killMoney;
  if (a.wild) {
    if (hunter) m.score[m.hunters] += T.wildKillPoints;
    if (a.boss && hunter) bossDown(g, a, hunter);
    removeWild(g, a);
  } else {
    dropCarried(g, a);
    endSpecial(g, a);
    endArms(g, a);
    endEffects(g, a);
    a.lives--;
    a.deaths++;
    a.respawnAt = a.lives > 0 ? g.now + T.respawnTime * 1000 : null;
    if (hunter) {
      hunter.kills++;
      hunter.pts += T.killPoints;
      m.score[m.hunters] += T.killPoints;
    }
  }
  const as = a.wild ? undefined : assists(g, a, hunter);
  g.dirtyR = true;
  g.emit({ t: 'kill', id: a.id, by: by?.id ?? null, w, name: nameOf(a), byName: by ? nameOf(by) : undefined, as });
}

/** The reward for the boss is shared, whoever fired the last shot. */
function bossDown(g, a, by) {
  const hunters = side(g, 'hunter');
  for (const p of hunters) p.money += Math.round(BOSS.reward / hunters.length);
  g.match.score[g.match.hunters] += BOSS.points;
  by.pts += BOSS.points;
  g.emit({ t: 'msg', m: `${by.name} složil medvěda! Lovci si dělí ${BOSS.reward} $ a mají ${BOSS.points} body navíc.` });
}

const bountyOf = (g, p) => (isHunter(p) && p.sales > 0 && bestSeller(g) === p.id ? ANIMAL_MONEY.bounty : 0);

export default {
  id: T.id,
  rules: T,

  start(g) {
    g.match = { score: { A: 0, B: 0 } };
    startHalf(g, 1);
  },

  tick(g) {
    const m = g.match;
    if (m.phase === 'live') { checkLive(g); return; }
    if (g.now < m.endsAt) return;
    if (m.phase === 'prep') setPhase(g, 'live', g.settings.roundTime);
    else if (m.phase === 'roundEnd') {
      if (m.round < g.settings.roundsPerHalf) {
        m.round++;
        for (const p of g.players.values()) p.money += isHunter(p) ? T.roundMoney : ANIMAL_MONEY.round;
        startRound(g);
      } else if (m.half === 1) setPhase(g, 'halftime', T.halftime);
      else {
        const { A, B } = m.score;
        setPhase(g, 'matchEnd', T.matchEndTime, { winner: A === B ? null : A > B ? 'A' : 'B' });
      }
    } else if (m.phase === 'halftime') startHalf(g, 2);
    else g.finished = true;
  },

  join(g, p) {
    const m = g.match, active = m.phase === 'prep' || m.phase === 'live';
    p.role = p.team === m.hunters ? 'hunter' : 'animal';
    resetEconomy(p, isHunter(p) ? T.startMoney + T.roundMoney * (m.round - 1) : ANIMAL_MONEY.start + ANIMAL_MONEY.round * (m.round - 1));
    p.maxHp = isHunter(p) ? HUNTER.hp : ANIMALS[p.species].hp;
    p.st = 'spectate';
    p.lives = isHunter(p) ? 1 : g.settings.animalLives;
    if (!isHunter(p) && active) spawnAnimal(g, p);
    else if (isHunter(p) && m.phase === 'prep') spawnHunter(g, p, side(g, 'hunter').length - 1);
    g.dirtyR = true;
  },

  leave(g) { g.dirtyR = true; },

  damageScale(g, by, to) {
    if (by.role !== to.role) return 1;
    return isHunter(by) ? FRIENDLY_FIRE : 0;
  },

  onDefeat(g, a, by, w) {
    if (isHunter(a)) {
      dropCarried(g, a);
      knockDown(g, a, by, w);
      a.downedBy.as = assists(g, a, by);
    } else killAnimal(g, a, by, w);
  },

  onSale(g, c, by) {
    const m = g.match, hunters = side(g, 'hunter'), money = ANIMALS[c.s].value * (c.gold ? EVENTS.goldduck.value : c.boss ? BOSS.value : 1);
    const pts = c.wild ? T.wildSalePoints : T.salePoints;
    for (const p of hunters) p.money += Math.round(money / hunters.length);
    m.score[m.hunters] += pts;
    if (by) { by.sold++; by.sales++; by.pts += pts; }
    g.dirtyR = true;
    g.emit({ t: 'sold', by: by?.id ?? null, money, pts, s: c.s, gold: c.gold || undefined });
  },

  bountyOf,

  onDamage(g, a, by, amt) {
    if (a.wild || by.wild || a === by) return;
    a.hurtBy.set(by.id, g.now);
    if (!isHunter(by) && isHunter(a)) { by.money += amt * ANIMAL_MONEY.perDmg; g.dirtyMoney = true; }
  },

  onFlip(g, by) {
    if (by.wild || isHunter(by)) return;
    by.money += ANIMAL_MONEY.truckFlip;
    g.dirtyR = true;
  },

  onEaten(g, p) {
    p.lives++;
    p.money += ANIMAL_MONEY.eaten;
    g.dirtyR = true;
  },
};
