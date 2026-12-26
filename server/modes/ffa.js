// Everybody against everybody: players choose hunter or animal, die, come back and collect points until the time is up.
import { ANIMALS, ANIMAL_MONEY, BOSS, EVENTS, FFA_MODE } from '../../shared/defs.js';
import { isAlive, isHunter, nameOf } from '../actors.js';
import { populate, removeWild } from '../ai.js';
import { dropCarried, spawnCarcass } from '../carcasses.js';
import { planEvents, startEvent } from '../events.js';
import { maxHpOf, refillAmmo, resetEconomy } from '../economy.js';
import { exitTruck, leaveSeat, resetTruck } from '../truck.js';
import { hiddenSpot, pointsFor, shareAt, useZone } from '../zones.js';
import { assists, farSpot, revive, setPhase, settle, spawnAnimalAt } from './common.js';

const T = FFA_MODE, P = T.points;
/** The match goes from district to district; each stay is like a round of its own for the events. */
const stages = (g) => (g.zone ? Math.ceil(g.settings.ffaTime / T.zoneTime) : 1);
const stageTime = (g, n) => Math.min(T.zoneTime, g.settings.ffaTime - n * T.zoneTime);
function stage(g, n) {
  for (const w of [...g.wildlife.values()]) if (w.gold) removeWild(g, w);
  startEvent(g, n, g.zone ? stageTime(g, n) : g.settings.ffaTime);
}
const all = (g) => [...g.players.values()];
const rank = (a, b) => b.pts - a.pts || b.kills - a.kills || a.deaths - b.deaths;

/** Far from everybody else, looking towards the middle. */
function spawn(g, p) {
  const { animals, wildlife, hunters } = g.map.spawns, others = all(g).filter((q) => q !== p);
  const s = g.match.phase === 'live' && hiddenSpot(g, others) || farSpot(g, [...animals, ...wildlife, ...hunters.slice(0, 2)], others), spot = { x: s.x, z: s.z, yaw: Math.atan2(s.x, s.z) };
  p.role = p.nextRole;
  p.lives = 1;
  arise(g, p, spot);
}
function arise(g, p, spot) {
  if (!isHunter(p)) { spawnAnimalAt(g, p, spot); return; }
  refillAmmo(p);
  revive(g, p, maxHpOf(p));
  g.placeAt(p, spot);
  g.emit({ t: 'ammo', id: p.id, left: { ...p.ammo } });
}
function enter(g, p) {
  p.nextRole = p.team === 'A' ? 'hunter' : 'animal'; // the team of the lobby is the first choice
  resetEconomy(p, T.startMoney);
  spawn(g, p);
}

/** The best player; the one who got there first when it is a tie. */
function findLeader(g) {
  const m = g.match, old = g.players.get(m.leader);
  let best = old?.pts > 0 ? old : null;
  for (const p of g.players.values()) if (p.pts > (best?.pts ?? 0)) best = p;
  if (best?.id === m.leader) return;
  m.leader = best?.id ?? null;
  if (best) g.emit({ t: 'msg', m: `Do vedení jde ${best.name}. Kdo ho složí, dostane ${T.bounty} $ a bod navíc.` });
}
function score(g, p, pts, money = 0) {
  p.pts += pts;
  p.money += money;
  g.dirtyR = true;
  if (pts) findLeader(g);
}

function kill(g, a, by, w) {
  const killer = by && !by.wild && by !== a ? by : null, share = shareAt(g, a.pos);
  let as;
  if (a.wild) {
    spawnCarcass(g, a);
    if (killer) score(g, killer, a.boss ? BOSS.points : 0, a.boss ? BOSS.reward : Math.round(T.wildKillMoney * share));
    removeWild(g, a);
  } else {
    dropCarried(g, a);
    leaveSeat(g, a);
    if (!isHunter(a)) spawnCarcass(g, a);
    settle(g, a);
    Object.assign(a, { st: 'dead', hp: 0, lives: 1, respawnAt: g.now + T.respawnTime * 1000 });
    a.deaths++;
    as = assists(g, a, killer, 10, () => T.assistMoney);
    if (killer) {
      const wanted = g.match.leader === a.id;
      killer.kills++;
      score(g, killer, pointsFor(g, killer.id, isHunter(a) ? P.hunterKill : P.animalKill, share) + (wanted ? P.bounty : 0), Math.round(T.killMoney * share) + (wanted ? T.bounty : 0));
    }
  }
  g.dirtyR = true;
  g.emit({ t: 'kill', id: a.id, by: by?.id ?? null, w, name: nameOf(a), byName: by ? nameOf(by) : undefined, as });
}

function finish(g) {
  const list = all(g).sort(rank), [a, b] = list, tie = b && rank(a, b) === 0;
  for (const p of list) settle(g, p);
  const winner = !a || tie || a.pts <= 0 ? null : a.id;
  setPhase(g, 'matchEnd', T.matchEndTime, { winner, reason: 'Čas vypršel.' });
  g.match.end = {
    title: winner ? `Vyhrává ${a.name}!` : 'Remíza!', won: null, winners: winner ? [winner] : [],
    sub: winner ? `${a.pts} bodů, ${a.kills} zabití, ${a.deaths}× smrt` : 'Nikdo nebyl jasně nejlepší.',
  };
}

export default {
  id: T.id,
  rules: { wildlife: T.wildlife, eatTime: T.eatTime, prepTime: T.prepTime, wildHuntsAll: true, buyAnywhere: T.shopTime },

  start(g) {
    useZone(g, 0);
    if (g.zone) resetTruck(g.truck, g.map, g.world);
    g.match = { zone: 0, zoneAt: Infinity, score: { A: 0, B: 0 }, half: 1, round: 1, hunters: null, leader: null, spotAt: Infinity, event: null };
    g.plan = planEvents(g, stages(g));
    startEvent(g, 0, stages(g) > 1 ? T.zoneTime : g.settings.ffaTime);
    for (const p of g.players.values()) enter(g, p);
    populate(g);
    g.bossAt = g.now + (T.prepTime + g.settings.ffaTime * (0.4 + g.random() * 0.2)) * 1000; // Brumla visits every match once
    setPhase(g, 'prep', T.prepTime);
  },

  tick(g) {
    const m = g.match;
    if (m.phase === 'live') {
      for (const p of g.players.values()) if (p.st === 'dead' && g.now >= p.respawnAt) spawn(g, p);
      if (g.now >= m.zoneAt) { // the hunt moves on, and the shop with it
        m.zoneAt = g.now + T.zoneTime * 1000;
        if (useZone(g, ++m.zone)) g.emit({ t: 'msg', m: `Lov se stěhuje, nový revír: ${g.zone.name}. Výkup je teď tam.` });
        stage(g, m.zone);
        if (m.event) g.emit({ t: 'msg', m: `${m.event.name}! ${m.event.desc}` });
      }
      if (g.now >= m.spotAt) {
        m.spotAt = g.now + T.spotEvery * 1000;
        const p = g.players.get(m.leader);
        if (p && isAlive(p)) g.emit({ t: 'spot', id: p.id, time: T.spotTime });
      }
    }
    if (g.now < m.endsAt) return;
    if (m.phase === 'prep') {
      for (const p of g.players.values()) p.spawnedAt = g.now; // the shield and the shop start now
      m.spotAt = g.now + T.spotEvery * 1000;
      if (g.zone) m.zoneAt = g.now + T.zoneTime * 1000;
      setPhase(g, 'live', g.settings.ffaTime);
    } else if (m.phase === 'live') finish(g);
    else g.finished = true;
  },
  resume(g, away) { g.match.spotAt += away; g.match.zoneAt += away; g.bossAt += away; },

  join(g, p) { enter(g, p); if (g.match.phase === 'matchEnd') p.st = 'spectate'; },
  leave(g, p) { if (g.match.leader === p.id) { g.match.leader = null; findLeader(g); } g.dirtyR = true; },

  onPick(g, p) {
    if (g.match.phase !== 'prep' || p.st !== 'alive' || (p.role === p.nextRole && (isHunter(p) || p.species === p.nextSpecies))) return;
    const { yaw } = p;
    if (p.seat !== null) exitTruck(g, p);
    const spot = { x: p.pos[0], z: p.pos[2], yaw };
    p.role = p.nextRole;
    arise(g, p, spot);
  },

  foes: (a, b) => !(a.wild && b.wild),
  teamOf: (p) => `P${p.id}`,
  label: ({ match: m }) => ({ prep: 'Vyber si, za koho budeš', matchEnd: 'Konec zápasu' }[m.phase] ?? 'Všichni proti všem'),
  state(g) {
    const list = all(g).sort(rank);
    return { scores: list.map((p) => ({ id: p.id, pts: p.pts })), leader: g.match.leader, end: g.match.end, objective: null };
  },

  damageScale(g, by, to) {
    if (by === to) return 0.5;
    if (!to.wild && g.now - to.spawnedAt < T.shield * 1000) return 0;
    return by.wild && to.wild ? 0 : 1;
  },
  onDefeat: kill,
  onDamage(g, a, by) { if (!a.wild && !by.wild && a !== by) a.hurtBy.set(by.id, g.now); },
  bountyOf: (g, p) => (g.match.leader === p.id ? T.bounty : 0),
  onFlip(g, by) { if (!by.wild && !isHunter(by)) score(g, by, 0, ANIMAL_MONEY.truckFlip); },
  onSale(g, c, by) {
    const share = c.share ?? 1, money = Math.round(ANIMALS[c.s].value * (c.gold ? EVENTS.goldduck.value : c.boss ? BOSS.value : 1) * share), pts = pointsFor(g, by?.id ?? 0, c.wild ? P.wildSale : P.sale, share);
    if (by) { by.sold++; score(g, by, pts, money); }
    g.emit({ t: 'sold', by: by?.id ?? null, money, pts, s: c.s, half: share < 1 || undefined });
  },
  onEaten(g, p, c) {
    p.hp = p.maxHp;
    score(g, p, c.wild ? P.wildEaten : P.eaten, ANIMAL_MONEY.eaten * (c.gold ? EVENTS.goldduck.value : 1));
  },
};
