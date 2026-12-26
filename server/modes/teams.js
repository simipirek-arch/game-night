// Hunters against animals: two halves, the teams swap roles in between.
import { ANIMALS, ANIMAL_MONEY, BOSS, EVENTS, HUNTER, TEAM_MODE, freshTruckUp } from '../../shared/defs.js';
import { isAlive, isHunter, nameOf } from '../actors.js';
import { spawnCarcass, dropCarried } from '../carcasses.js';
import { knockDown } from '../combat.js';
import { isBeingRevived } from '../holds.js';
import { resetEconomy } from '../economy.js';
import { populate, removeWild } from '../ai.js';
import { resetTruck } from '../truck.js';
import { endSpecial } from '../specials.js';
import { endArms } from '../arms.js';
import { endEffects } from '../effects.js';
import { hiddenSpot, pointsFor, shareAt, useZone } from '../zones.js';
import { around, assists as sharedAssists, byRole, setPhase, settle, spawnAnimalAt, spawnHunter } from './common.js';

const T = TEAM_MODE;
const FRIENDLY_FIRE = 0.5;
const START_AWAY = 125;     // metres: on big maps the animals start this far from the hunters where they can, so that the hunt begins with a search
const other = (team) => (team === 'A' ? 'B' : 'A');
const side = byRole;

function startHalf(g, half) {
  g.match.half = half;
  g.match.round = 1;
  g.match.hunters = half === 1 ? 'A' : 'B';
  g.truck.up = freshTruckUp();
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
  if (useZone(g, g.match.round - 1) || g.match.half === 2 && g.match.round === 1 && g.zone) g.emit({ t: 'msg', m: `Dnešní revír: ${g.zone.name}.` });
  resetTruck(g.truck, g.map, g.world);
  for (const p of g.players.values()) p.carry = p.seat = p.hold = null;
  side(g, 'hunter').forEach((p, i) => spawnHunter(g, p, i)); // first, for the animals keep away from them
  for (const p of side(g, 'animal')) { p.lives = g.settings.animalLives; spawnAnimal(g, p); }
  populate(g);
  setPhase(g, 'prep', T.prepTime);
}

/** Animals appear at a random spot among those farthest from the hunters. */
function spawnAnimal(g, p) {
  const hunters = side(g, 'hunter').filter(isAlive), animals = side(g, 'animal').filter((a) => a !== p && isAlive(a));
  const hidden = g.match.phase === 'live' && hiddenSpot(g, hunters);
  if (hidden) { spawnAnimalAt(g, p, hidden); return; }
  const near = (s, list, most = 80) => list.reduce((d, h) => Math.min(d, Math.hypot(h.pos[0] - s.x, h.pos[2] - s.z)), most);
  const ranked = g.map.spawns.animals
    .map((s) => ({ s, d: near(s, hunters, g.zone ? START_AWAY : 80) + Math.min(near(s, animals), 8) * 3 + g.random() * 20 }))
    .sort((a, b) => b.d - a.d);
  spawnAnimalAt(g, p, ranked[0].s);
}

function endRound(g, reason, winner, wiped = false) {
  for (const p of g.players.values()) settle(g, p);
  setPhase(g, 'roundEnd', T.roundEndTime, { reason, winner, wiped });
}

function checkLive(g) {
  const hunters = side(g, 'hunter'), animals = side(g, 'animal');
  for (const p of hunters) if (p.st === 'down' && g.now >= p.downUntil && !isBeingRevived(g, p)) killHunter(g, p);
  for (const p of animals) if (p.st === 'dead' && p.respawnAt !== null && g.now >= p.respawnAt) spawnAnimal(g, p);

  const m = g.match;
  // Players who joined late or dropped out do not decide the round; a short dropout changes nothing.
  const fielded = hunters.filter((p) => p.st !== 'spectate' && around(g, p));
  if (fielded.length && !fielded.some((p) => p.st === 'alive')) {
    for (const p of fielded) if (p.st === 'down') killHunter(g, p);
    m.score[other(m.hunters)] += T.wipeBonus;
    endRound(g, `Všichni lovci jsou vyřízení! Bonus ${T.wipeBonus} bodů.`, other(m.hunters), true);
    return;
  }
  const prey = animals.filter((p) => around(g, p));
  if (prey.length && prey.every((p) => p.lives <= 0)) {
    m.score[m.hunters] += T.wipeBonus;
    endRound(g, `Zvěř je vyhubená! Bonus ${T.wipeBonus} bodů.`, m.hunters, true);
    return;
  }
  if (g.now >= m.endsAt) endRound(g, 'Čas vypršel.');
}

const assists = (g, a, killer) => sharedAssists(g, a, killer, T.assistTime, (p) => (isHunter(p) ? T.assistMoney : ANIMAL_MONEY.assist));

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
  if (by && by.role === 'animal') { by.kills++; const n = pointsFor(g, by.team, T.hunterKillPoints, shareAt(g, p.pos)); by.pts += n; g.match.score[by.team] += n; by.money += ANIMAL_MONEY.kill + bountyOf(g, p); }
  g.emit({ t: 'kill', id: p.id, by: d.by, w: d.w, name: p.name, byName: d.byName, as: d.as });
}

function killAnimal(g, a, by, w) {
  const m = g.match, share = shareAt(g, a.pos);
  spawnCarcass(g, a);
  a.st = 'dead';
  const hunter = by && isHunter(by) ? by : null;
  if (hunter) hunter.money += Math.round((a.wild ? T.wildKillMoney : T.killMoney) * share);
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
      const n = pointsFor(g, m.hunters, T.killPoints, share);
      hunter.pts += n;
      m.score[m.hunters] += n;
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

  label: ({ match: m }) => ({ prep: 'Příprava', roundEnd: 'Konec kola', halftime: 'Přestávka', matchEnd: 'Konec zápasu' }[m.phase] ?? `Kolo ${m.round} · ${m.half}. poločas`),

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
    const m = g.match, hunters = side(g, 'hunter'), share = c.share ?? 1, money = Math.round(ANIMALS[c.s].value * (c.gold ? EVENTS.goldduck.value : c.boss ? BOSS.value : 1) * share);
    const pts = pointsFor(g, m.hunters, c.wild ? T.wildSalePoints : T.salePoints, share);
    for (const p of hunters) p.money += Math.round(money / hunters.length);
    m.score[m.hunters] += pts;
    if (by) { by.sold++; by.sales++; by.pts += pts; }
    g.dirtyR = true;
    g.emit({ t: 'sold', by: by?.id ?? null, money, pts, s: c.s, gold: c.gold || undefined, half: share < 1 || undefined });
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
