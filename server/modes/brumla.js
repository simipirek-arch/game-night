// The final boss of the co-op: a huge bear with a chainsaw. Data in BRUMLA.
import { ANIMALS, BRUMLA, WEAPONS } from '../../shared/defs.js';
import { centre, dist, dist2d, eyeOf, isAlive, isHunter } from '../actors.js';
import { addWild, calmDown, charge, nearestHunter, saw, say, sees, setMood, walkTo } from '../ai.js';
import { damage, push } from '../combat.js';
import { slow } from '../effects.js';
import { launch } from '../projectiles.js';
import { quake } from '../specials.js';

const B = BRUMLA;
const phaseOf = (w) => { const k = w.hp / w.maxHp; return k > B.phase2 ? 1 : k > B.phase3 ? 2 : 3; };
const yawTo = (a, b) => Math.atan2(a[0] - b[0], a[2] - b[2]);

export function spawnBrumla(g, n, spot) {
  const w = addWild(g, 'bear', [spot.x, 0, spot.z], { boss: true, name: B.name, hp: Math.round(B.hp[0] + B.hp[1] * n), arm: B.arm, brain: think, charge: B.charge });
  Object.assign(w, { stage: 1, players: n, chargeAt: g.now + 5000, throwAt: g.now + 9000, callAt: 0, roarAt: g.now + 4000, quakeAt: 0, stunUntil: 0 });
  g.emit({ t: 'roar', id: w.id });
  g.emit({ t: 'msg', m: 'Přichází Medvěd Brumla s motorovkou!' });
  return w;
}
/** Damage factors: his thick fur, the weak head, and the seconds after he ran into something. */
export function brumlaScale(g, w, cause, part) {
  if (cause === 'own') return B.dynamite.scale;
  return (part === 'head' ? B.head : B.body) * (g.now < w.stunUntil ? B.dazed : 1);
}
export function brumlaState(g) {
  const w = g.wildlife.get(g.match.bossId);
  return w ? { id: w.id, name: B.name, hp: Math.ceil(w.hp / w.maxHp * 100), phase: phaseOf(w), dazed: g.now < w.stunUntil } : null;
}

function think(g, w, near, d) {
  const stage = phaseOf(w);
  if (stage !== w.stage) enterStage(g, w, stage);
  w.thinkAt = g.now + 150;
  if (w.mood === 'charge') {
    if (g.now > w.moodUntil) calmDown(g, w, B.charge.rest);
    saw(g, w, false);
    return;
  }
  if (g.match.phase !== 'live' || !near) { saw(g, w, false); w.speed = 0; return; }
  if (!w.target || !isAlive(w.target) || d < 5 || g.now > (w.lookAgain ?? 0)) { // rather whoever stands alone than always the same one
    w.lookAgain = g.now + 7000;
    const list = [...g.players.values()].filter((p) => isHunter(p) && isAlive(p) && dist(p.pos, w.pos) < d + 18);
    w.target = d < 5 ? near : list[Math.floor(g.random() * list.length)] ?? near;
  }
  const t = w.target, l = dist2d(t.pos, w.pos), at = t.seat !== null ? g.truck.pos : t.pos, sight = sees(g, w, t);
  if (w.mood !== 'attack') setMood(w, 'attack', Infinity);
  if (g.now > w.roarAt && l < 16) { roar(g, w); w.roarAt = g.now + B.roarEvery * 1000 / (stage === 3 ? 2 : 1); }
  if (stage > 1 && g.now > w.callAt) callWolves(g, w);
  if (stage > 1 && sight && l > 9 && l < 34 && g.now > w.throwAt) { throwDynamite(g, w, t, l); return; }
  if (stage === 3 && l < 6 && g.now > w.quakeAt) { w.quakeAt = g.now + B.quakeEvery * 1000; quake(g, w, { ...ANIMALS.bear.special, dmg: ANIMALS.bear.special.dmg * B.quakeScale }); }
  if (sight && l > 6 && l < 26 && g.now > w.chargeAt && g.now > w.readyAt) {
    w.chargeAt = g.now + B.charge.every[stage - 1] * 1000;
    charge(g, w, t);
    return;
  }
  if (l > 2.2) walkTo(g, w, at[0], at[2], B.speed[stage - 1]); else { w.speed = 0; w.heading = yawTo(w.pos, t.pos); }
  cut(g, w, stage);
}
/** The chainsaw: everybody in front of him, in the rhythm of his thoughts. */
function cut(g, w, stage) {
  const [, d] = nearestHunter(g, w.pos);
  saw(g, w, d < 12);
  for (const h of g.players.values()) {
    if (!isHunter(h) || !isAlive(h) || h.seat !== null || dist(centre(h), centre(w)) > B.reach + (h === w.target ? 0 : -0.6)) continue;
    const a = Math.cos(yawTo(w.pos, h.pos) - w.yaw);
    if (a < 0.3 || !sees(g, w, h)) continue;
    damage(g, h, B.dps * 0.15 * (stage === 3 ? 1.25 : 1), { by: w, w: B.arm, p: centre(h) });
    push(g, h, [-Math.sin(w.yaw) * 1.4, 0, -Math.cos(w.yaw) * 1.4]);
  }
}
function enterStage(g, w, stage) {
  w.stage = stage;
  w.callAt = g.now;
  roar(g, w);
  g.dirtyR = true;
  g.emit({ t: 'msg', m: stage === 2 ? 'Brumla vytáhl dynamit a volá vlky!' : 'Brumla zuří! Dupe, řve a zrychluje.' });
}
function roar(g, w) {
  const { radius, time, slow: k } = ANIMALS.bear.ability;
  g.emit({ t: 'roar', id: w.id });
  say(g, w, 'rage');
  for (const h of g.players.values()) if (isHunter(h) && isAlive(h) && dist(h.pos, w.pos) <= radius) slow(g, h, time, k);
}
function callWolves(g, w) {
  w.callAt = g.now + B.wolves.every * 1000;
  const wolves = [...g.wildlife.values()].filter((x) => x.species === 'wolf').length, n = Math.min(B.wolves.max - wolves, Math.round(B.wolves.count[0] + B.wolves.count[1] * w.players));
  if (n <= 0) return;
  say(g, w, 'howl');
  const spots = [...g.world.map.spawns.wildlife].sort((a, b) => Math.abs(Math.hypot(a.x - w.pos[0], a.z - w.pos[2]) - 25) - Math.abs(Math.hypot(b.x - w.pos[0], b.z - w.pos[2]) - 25));
  for (let i = 0; i < n; i++) addWild(g, 'wolf', [spots[i % 3].x + i * 0.7, 0, spots[i % 3].z], { orders: 'hunt' });
}
/** In an arc to where the target will be. */
function throwDynamite(g, w, t, l) {
  w.throwAt = g.now + B.dynamite.every * 1000 * (w.stage === 3 ? 0.7 : 1);
  const o = eyeOf(w), { speed, gravity } = WEAPONS.dynamite.proj, s = Math.min(0.95, l * gravity / (speed * speed)), up = Math.asin(s) / 2 + 0.08;
  const yaw = yawTo(w.pos, [t.pos[0] + t.vel[0] * 0.5, 0, t.pos[2] + t.vel[2] * 0.5]);
  w.heading = yaw;
  const stand = [...w.vel]; // his own speed would add to the throw
  w.vel = [0, 0, 0];
  launch(g, w, 'dynamite', o, [-Math.sin(yaw) * Math.cos(up), Math.sin(up), -Math.cos(yaw) * Math.cos(up)]);
  w.vel = stand;
  say(g, w, 'warn');
}
